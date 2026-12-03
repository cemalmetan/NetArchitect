<?php

namespace Tests\Feature;

use App\Auth\LoginThrottle;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_reset_link_opens_the_app_and_sets_a_new_password(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'ayse@example.test']);
        foreach (range(1, 3) as $i) {
            app(LoginThrottle::class)->fail('ayse@example.test', '203.0.113.9');
        }

        $this->postJson('/api/auth/forgot-password', ['email' => 'Ayse@Example.test'])->assertOk();

        $token = null;
        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $notification) use ($user, &$token) {
            $token = $notification->token;
            $url = $notification->toMail($user)->actionUrl;

            return str_contains($url, '/reset-password?token=') && str_contains($url, 'email=ayse%40example.test');
        });

        $this->postJson('/api/auth/reset-password', [
            'token' => $token, 'email' => 'ayse@example.test', 'password' => 'new-pass-123', 'password_confirmation' => 'other',
        ])->assertUnprocessable();

        $this->postJson('/api/auth/reset-password', [
            'token' => $token, 'email' => 'ayse@example.test', 'password' => 'new-pass-123', 'password_confirmation' => 'new-pass-123',
        ])->assertOk();

        $user->refresh();
        $this->assertTrue(Hash::check('new-pass-123', $user->password));
        $this->assertNull(app(LoginThrottle::class)->lockedUntil('ayse@example.test'));

        // The link works only once.
        $this->postJson('/api/auth/reset-password', [
            'token' => $token, 'email' => 'ayse@example.test', 'password' => 'again-pass-123', 'password_confirmation' => 'again-pass-123',
        ])->assertUnprocessable()->assertJsonPath('error', 'invalid_token');
    }

    public function test_unknown_and_disabled_accounts_get_the_same_answer_and_no_email(): void
    {
        Notification::fake();
        $disabled = User::factory()->create();
        $disabled->forceFill(['disabled_at' => now()])->save();

        $this->postJson('/api/auth/forgot-password', ['email' => 'nobody@example.test'])->assertOk()->assertExactJson(['ok' => true]);
        $this->postJson('/api/auth/forgot-password', ['email' => $disabled->email])->assertOk()->assertExactJson(['ok' => true]);

        Notification::assertNothingSent();
    }

    public function test_wrong_token_is_rejected(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/auth/reset-password', [
            'token' => 'made-up', 'email' => $user->email, 'password' => 'new-pass-123', 'password_confirmation' => 'new-pass-123',
        ])->assertUnprocessable()->assertJsonPath('error', 'invalid_token');
    }
}
