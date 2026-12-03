<?php

namespace App\Console\Commands;

use App\Auth\LoginThrottle;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

/**
 * Creates a user from the command line, or updates an existing one (new password, admin rights,
 * unlock, re-enable). Used for the first administrator of a new installation and for recovering
 * access when nobody can sign in.
 */
class CreateUser extends Command
{
    protected $signature = 'netarchitect:user
        {email : Email address used to sign in}
        {--name= : Display name (asked for when creating a user)}
        {--password= : Password (asked for securely when omitted)}
        {--admin : Give the user administrator rights}';

    protected $description = 'Create a NetArchitect user, or reset an existing user\'s password';

    public function handle(): int
    {
        $email = mb_strtolower(trim($this->argument('email')));
        $user = User::where('email', $email)->first();

        $name = $this->option('name') ?? ($user ? $user->name : $this->ask('Name'));
        $password = $this->option('password') ?? $this->secret($user ? 'New password' : 'Password');

        $validator = Validator::make(
            ['email' => $email, 'name' => $name, 'password' => $password],
            [
                'email' => ['required', 'email', 'max:255'],
                'name' => ['required', 'string', 'max:255'],
                'password' => ['required', 'string', 'min:8', 'max:255'],
            ],
        );
        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $user ??= new User(['email' => $email]);
        $created = ! $user->exists;
        $user->fill(['name' => $name, 'password' => $password]);
        $user->forceFill(['disabled_at' => null]);
        if ($this->option('admin')) {
            $user->forceFill(['is_admin' => true]);
        }
        $user->save();
        // Lift any failed-login lock on this address, from every IP.
        app(LoginThrottle::class)->clear($email);

        $role = $user->is_admin ? 'administrator' : 'user';
        $this->info($created
            ? "Created {$role} {$email}."
            : "Updated {$email}: new password set, account unlocked ({$role}).");

        return self::SUCCESS;
    }
}
