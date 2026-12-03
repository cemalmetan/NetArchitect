<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([DeviceModelSeeder::class, BrandSeeder::class]);

        // Known-password admin account for local development only; never created on a real server.
        // Real installations create their first administrator with: php artisan netarchitect:user
        if (app()->environment('local', 'testing')) {
            User::factory()->create([
                'name' => 'Test User',
                'email' => 'test@example.com',
            ])->forceFill(['is_admin' => true])->save();
        }
    }
}
