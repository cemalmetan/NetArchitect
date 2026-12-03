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

        // Testte istekler aynı uygulama örneğini paylaşır; guard'ın önbelleğindeki kullanıcıyı
        // temizlemezsek token hiç denetlenmeden önceki isteğin kullanıcısı döner.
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

        // Kilitliyken doğru parola da reddedilir.
        $this->attempt('password')->assertStatus(423);

        $this->travel(3)->hours();
        $this->travel(1)->seconds();

        $this->attempt('password')->assertOk();
    }

    public function test_successful_login_resets_the_counter(): void
    {
        $user = User::factory()->create(['email' => 'admin@example.test']);

        $this->attempt('wrong');
        $this->attempt('wrong');
        $this->attempt('password')->assertOk();

        $this->assertSame(0, $user->fresh()->failed_login_attempts);
    }
}
