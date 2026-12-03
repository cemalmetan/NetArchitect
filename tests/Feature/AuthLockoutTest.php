<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthLockoutTest extends TestCase
{
    use RefreshDatabase;

    private function attempt(string $password)
    {
        return $this->postJson('/api/auth/login', [
            'email' => 'admin@example.test',
            'password' => $password,
        ]);
    }

    public function test_login_returns_token_and_me_works(): void
    {
        User::factory()->create(['email' => 'admin@example.test']);

        $token = $this->attempt('password')->assertOk()->json('access_token');

        $this->getJson('/api/auth/me', ['Authorization' => "Bearer $token"])
            ->assertOk()
            ->assertJsonPath('email', 'admin@example.test');
    }

    public function test_expired_token_can_be_refreshed(): void
    {
        User::factory()->create(['email' => 'admin@example.test']);
        $old = $this->attempt('password')->json('access_token');

        // In tests, requests share the same application instance; unless we clear the user cached in
        // the guard, the previous request's user is returned without the token ever being checked.
        $this->app['auth']->forgetGuards();

        $this->travel(61)->minutes();
        $this->getJson('/api/auth/me', ['Authorization' => "Bearer $old"])->assertUnauthorized();

        $this->app['auth']->forgetGuards();
        $new = $this->postJson('/api/auth/refresh', [], ['Authorization' => "Bearer $old"])
            ->assertOk()
            ->assertJsonPath('user.email', 'admin@example.test')
            ->json('access_token');

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/auth/me', ['Authorization' => "Bearer $new"])->assertOk();
    }

    public function test_token_of_deleted_user_cannot_be_refreshed(): void
    {
        $user = User::factory()->create(['email' => 'admin@example.test']);
        $token = $this->attempt('password')->json('access_token');
        $user->delete();

        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/refresh', [], ['Authorization' => "Bearer $token"])->assertUnauthorized();
    }

    public function test_refresh_without_token_is_rejected(): void
    {
        $this->postJson('/api/auth/refresh')->assertUnauthorized();
    }

    public function test_me_requires_token(): void
    {
        $this->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_three_failures_lock_the_account_for_three_hours(): void
    {
        User::factory()->create(['email' => 'admin@example.test']);

        $this->attempt('wrong')->assertStatus(401)->assertJsonPath('remaining_attempts', 2);
        $this->attempt('wrong')->assertStatus(401)->assertJsonPath('remaining_attempts', 1);
        $this->attempt('wrong')->assertStatus(423)->assertJsonPath('error', 'account_locked');

        // While locked, even the right password is rejected.
        $this->attempt('password')->assertStatus(423);

        $this->travel(3)->hours();
        $this->travel(1)->seconds();

        $this->attempt('password')->assertOk();
    }

    public function test_successful_login_resets_the_counter(): void
    {
        User::factory()->create(['email' => 'admin@example.test']);

        $this->attempt('wrong');
        $this->attempt('wrong');
        $this->attempt('password')->assertOk();

        // The counter started again: two more failures are allowed before a lock.
        $this->attempt('wrong')->assertStatus(401)->assertJsonPath('remaining_attempts', 2);
    }

    public function test_a_lock_from_one_ip_does_not_block_the_owner_elsewhere(): void
    {
        User::factory()->create(['email' => 'admin@example.test']);

        foreach (range(1, 3) as $i) {
            $this->attemptFrom('203.0.113.9', 'admin@example.test', 'wrong');
        }
        $this->attemptFrom('203.0.113.9', 'admin@example.test', 'password')->assertStatus(423);

        $this->attemptFrom('198.51.100.7', 'admin@example.test', 'password')->assertOk();
    }

    public function test_many_failures_from_one_ip_block_that_ip(): void
    {
        User::factory()->create(['email' => 'admin@example.test']);

        // 20 failures spread over different addresses (never 3 on the same one).
        foreach (range(1, 19) as $i) {
            $this->attemptFrom('203.0.113.9', "guess{$i}@example.test", 'wrong')->assertStatus(401);
        }
        $this->attemptFrom('203.0.113.9', 'guess20@example.test', 'wrong')
            ->assertStatus(423)
            ->assertJsonPath('error', 'ip_locked');

        // The IP is blocked for every address, even with the right password...
        $this->attemptFrom('203.0.113.9', 'admin@example.test', 'password')
            ->assertStatus(423)
            ->assertJsonPath('error', 'ip_locked');
        // ...while other connections are not.
        $this->attemptFrom('198.51.100.7', 'admin@example.test', 'password')->assertOk();

        $this->travel(61)->minutes();
        $this->app['auth']->forgetGuards();
        $this->attemptFrom('203.0.113.9', 'admin@example.test', 'password')->assertOk();
    }

    public function test_failures_from_many_ips_lock_the_account_briefly(): void
    {
        User::factory()->create(['email' => 'admin@example.test']);

        // 10 failures, two from each of five IPs (no pair or IP limit reached).
        foreach (range(1, 9) as $i) {
            $this->attemptFrom('203.0.113.'.intdiv($i + 1, 2), 'admin@example.test', 'wrong')->assertStatus(401);
        }
        $this->attemptFrom('203.0.113.5', 'admin@example.test', 'wrong')
            ->assertStatus(423)
            ->assertJsonPath('error', 'account_locked');

        $this->attemptFrom('198.51.100.7', 'admin@example.test', 'password')->assertStatus(423);

        $this->travel(16)->minutes();
        $this->attemptFrom('198.51.100.7', 'admin@example.test', 'password')->assertOk();
    }

    public function test_unknown_addresses_are_counted_like_real_ones(): void
    {
        $this->attemptFrom('203.0.113.9', 'nobody@example.test', 'wrong')
            ->assertStatus(401)
            ->assertJsonPath('remaining_attempts', 2);
        $this->attemptFrom('203.0.113.9', 'nobody@example.test', 'wrong');
        $this->attemptFrom('203.0.113.9', 'nobody@example.test', 'wrong')
            ->assertStatus(423)
            ->assertJsonPath('error', 'account_locked');
    }

    public function test_admin_unlock_lifts_every_lock_of_the_address(): void
    {
        $admin = User::factory()->create(['email' => 'boss@example.test']);
        $admin->forceFill(['is_admin' => true])->save();
        $user = User::factory()->create(['email' => 'admin@example.test']);

        foreach (range(1, 3) as $i) {
            $this->attemptFrom('203.0.113.9', 'admin@example.test', 'wrong');
        }

        $listed = collect($this->actingAs($admin, 'api')->getJson('/api/users')->assertOk()->json())
            ->firstWhere('email', 'admin@example.test');
        $this->assertNotNull($listed['locked_until']);

        $this->actingAs($admin, 'api')->patchJson("/api/users/{$user->id}", ['unlock' => true])
            ->assertOk()
            ->assertJsonPath('locked_until', null);

        $this->app['auth']->forgetGuards();
        $this->attemptFrom('203.0.113.9', 'admin@example.test', 'password')->assertOk();
    }

    private function attemptFrom(string $ip, string $email, string $password)
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson('/api/auth/login', ['email' => $email, 'password' => $password]);
    }
}
