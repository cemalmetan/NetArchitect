<?php

namespace Tests\Feature;

use App\Auth\LoginThrottle;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class UserApiTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        $user = User::factory()->create();
        $user->forceFill(['is_admin' => true])->save();

        return $user;
    }

    public function test_only_administrators_manage_users(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'api');

        $this->getJson('/api/users')->assertForbidden();
        $this->postJson('/api/users', ['name' => 'X', 'email' => 'x@example.test', 'password' => 'secret-123'])->assertForbidden();
        $this->putJson("/api/users/{$user->id}", ['is_admin' => true])->assertForbidden();
        $this->assertFalse($user->fresh()->is_admin);
    }

    public function test_admin_creates_and_lists_users(): void
    {
        $this->actingAs($this->admin(), 'api');

        $this->postJson('/api/users', ['name' => 'Ayşe', 'email' => 'Ayse@Example.test', 'password' => 'secret-123'])
            ->assertCreated()
            ->assertJsonPath('email', 'ayse@example.test')
            ->assertJsonPath('is_admin', false)
            ->assertJsonMissingPath('password');

        $this->postJson('/api/users', ['name' => 'Dup', 'email' => 'ayse@example.test', 'password' => 'secret-123'])->assertUnprocessable();
        $this->postJson('/api/users', ['name' => 'Short', 'email' => 's@example.test', 'password' => 'short'])->assertUnprocessable();

        $this->getJson('/api/users')->assertOk()->assertJsonCount(2)->assertJsonFragment(['email' => 'ayse@example.test']);

        // The new user can sign in with the password the administrator set.
        auth('api')->logout();
        $this->postJson('/api/auth/login', ['email' => 'ayse@example.test', 'password' => 'secret-123'])->assertOk();
    }

    public function test_disabled_user_cannot_sign_in_or_use_an_existing_token(): void
    {
        $admin = $this->admin();
        $user = User::factory()->create(['password' => 'secret-123']);
        $token = auth('api')->login($user);

        $this->actingAs($admin, 'api')->putJson("/api/users/{$user->id}", ['disabled' => true])
            ->assertOk()->assertJsonPath('disabled', true);

        auth('api')->forgetUser();
        $this->withToken($token)->getJson('/api/projects')->assertUnauthorized()->assertJsonPath('error', 'account_disabled');
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'secret-123'])
            ->assertForbidden()->assertJsonPath('error', 'account_disabled');
        // A wrong password does not reveal that the account is disabled.
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'wrong-pass'])->assertUnauthorized();

        $this->actingAs($admin, 'api')->putJson("/api/users/{$user->id}", ['disabled' => false])->assertOk();
        auth('api')->forgetUser();
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'secret-123'])->assertOk();
    }

    public function test_admin_cannot_lock_themselves_out_and_one_admin_remains(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin, 'api');

        $this->putJson("/api/users/{$admin->id}", ['is_admin' => false])->assertUnprocessable();
        $this->putJson("/api/users/{$admin->id}", ['disabled' => true])->assertUnprocessable();

        $other = $this->admin();
        $this->putJson("/api/users/{$other->id}", ['is_admin' => false])->assertOk()->assertJsonPath('is_admin', false);
        $this->assertTrue($admin->fresh()->is_admin);
    }

    public function test_new_password_and_unlock_clear_the_login_lock(): void
    {
        $this->actingAs($this->admin(), 'api');
        $user = User::factory()->create();
        $throttle = app(LoginThrottle::class);
        $lock = fn () => collect(range(1, 3))->each(fn () => $throttle->fail($user->email, '203.0.113.9'));

        $lock();
        $until = $throttle->lockedUntil($user->email);
        $this->assertNotNull($until);
        $this->getJson('/api/users')->assertJsonFragment(['id' => $user->id, 'locked_until' => $until->toIso8601String()]);

        $this->putJson("/api/users/{$user->id}", ['password' => 'brand-new-pass'])->assertOk()->assertJsonPath('locked_until', null);
        $this->assertTrue(Hash::check('brand-new-pass', $user->fresh()->password));

        $lock();
        $this->putJson("/api/users/{$user->id}", ['unlock' => true])->assertOk()->assertJsonPath('locked_until', null);
        $this->assertNull($throttle->lockedUntil($user->email));
    }

    public function test_command_creates_an_administrator_and_resets_passwords(): void
    {
        $this->artisan('netarchitect:user', ['email' => 'Boss@Example.test', '--name' => 'Boss', '--password' => 'first-pass-1', '--admin' => true])
            ->assertSuccessful();
        $user = User::where('email', 'boss@example.test')->firstOrFail();
        $this->assertTrue($user->is_admin);

        $user->forceFill(['disabled_at' => now()])->save();
        foreach (range(1, 3) as $i) {
            app(LoginThrottle::class)->fail('boss@example.test', '203.0.113.9');
        }
        $this->artisan('netarchitect:user', ['email' => 'boss@example.test', '--password' => 'second-pass-2'])->assertSuccessful();
        $user->refresh();
        $this->assertTrue(Hash::check('second-pass-2', $user->password));
        $this->assertNull(app(LoginThrottle::class)->lockedUntil('boss@example.test'));
        $this->assertNull($user->disabled_at);

        $this->artisan('netarchitect:user', ['email' => 'x@example.test', '--name' => 'X', '--password' => 'short'])->assertFailed();
    }

    public function test_seeder_creates_the_test_account_only_outside_production(): void
    {
        // Run the seeder directly: db:seed itself asks for confirmation in production.
        $seed = fn () => $this->app->make(DatabaseSeeder::class)->setContainer($this->app)->__invoke();

        $this->app['env'] = 'production';
        $seed();
        $this->assertFalse(User::where('email', 'test@example.com')->exists());

        $this->app['env'] = 'local';
        $seed();
        $this->assertTrue(User::where('email', 'test@example.com')->value('is_admin'));
    }
}
