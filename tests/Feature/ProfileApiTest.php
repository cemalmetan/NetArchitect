<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ProfileApiTest extends TestCase
{
    use RefreshDatabase;

    private function profile(User $user, array $extra = []): array
    {
        return [
            'name' => 'Cemal',
            'email' => $user->email,
            'phone' => '0555 000 00 00',
            'title' => 'Ağ uzmanı',
            'company_name' => 'Acme Bilişim',
            'company_address' => 'Merkez Mah. 1. Sok. No:1',
            'company_phone' => '0212 000 00 00',
            'company_email' => 'info@example.com',
            'company_website' => 'www.example.com',
            'company_tax' => 'Merkez VD · 1234567890',
            'company_logo' => "/uploads/{$user->id}/abcDEF123.png",
            ...$extra,
        ];
    }

    public function test_user_updates_profile_and_company(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'api');

        $this->putJson('/api/profile', $this->profile($user))
            ->assertOk()
            ->assertJsonPath('company_name', 'Acme Bilişim')
            ->assertJsonPath('company_logo', "/uploads/{$user->id}/abcDEF123.png");

        $this->getJson('/api/auth/me')->assertJsonPath('title', 'Ağ uzmanı')->assertJsonMissingPath('password');
    }

    public function test_logo_must_come_from_own_upload_folder(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'api');

        foreach (['https://evil.example/logo.png', '/uploads/999/abc.png', "/uploads/{$user->id}/../x.png", "/uploads/{$user->id}/a.svg"] as $logo) {
            $this->putJson('/api/profile', $this->profile($user, ['company_logo' => $logo]))
                ->assertJsonValidationErrors('company_logo');
        }
    }

    public function test_email_must_stay_unique_and_admin_flag_cannot_be_set(): void
    {
        $other = User::factory()->create();
        $user = User::factory()->create();
        $this->actingAs($user, 'api');

        $this->putJson('/api/profile', $this->profile($user, ['email' => $other->email]))
            ->assertJsonValidationErrors('email');

        $this->putJson('/api/profile', $this->profile($user, ['is_admin' => true]))->assertOk();
        $this->assertFalse((bool) $user->fresh()->is_admin);
    }

    public function test_password_change_requires_current_password(): void
    {
        $user = User::factory()->create(['password' => 'eski-parola-123']);
        $this->actingAs($user, 'api');

        $this->putJson('/api/profile/password', [
            'current_password' => 'yanlis',
            'password' => 'yeni-parola-123',
            'password_confirmation' => 'yeni-parola-123',
        ])->assertJsonValidationErrors('current_password');

        $this->putJson('/api/profile/password', [
            'current_password' => 'eski-parola-123',
            'password' => 'yeni-parola-123',
            'password_confirmation' => 'yeni-parola-123',
        ])->assertNoContent();

        $this->assertTrue(Hash::check('yeni-parola-123', $user->fresh()->password));
    }

    public function test_profile_requires_authentication(): void
    {
        $this->putJson('/api/profile', [])->assertUnauthorized();
    }
}
