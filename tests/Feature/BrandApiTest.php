<?php

namespace Tests\Feature;

use App\Models\Brand;
use App\Models\User;
use Database\Seeders\BrandSeeder;
use Database\Seeders\DeviceModelSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BrandApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_seeder_creates_a_brand_for_every_master_vendor(): void
    {
        $this->seed([DeviceModelSeeder::class, BrandSeeder::class]);

        $this->assertTrue(Brand::where('name', 'MikroTik')->where('website', 'https://mikrotik.com')->exists());
        // Every brand has a ready-made logo and its file really is under public/images/brands.
        $this->assertSame(0, Brand::whereNull('logo')->count());
        foreach (Brand::pluck('logo') as $logo) {
            $this->assertFileExists(public_path(ltrim($logo, '/')));
        }
        $this->assertFalse(Brand::where('name', 'Generic')->exists());
    }

    public function test_everyone_lists_brands_but_only_admin_changes_them(): void
    {
        $brand = Brand::create(['name' => 'Acme']);
        $user = User::factory()->create();

        $this->actingAs($user, 'api')->getJson('/api/brands')->assertOk()->assertJsonPath('0.name', 'Acme');
        $this->putJson("/api/brands/{$brand->id}", ['name' => 'Acme', 'logo' => "/uploads/{$user->id}/abc.png"])->assertForbidden();
        $this->postJson('/api/brands', ['name' => 'Other'])->assertForbidden();
        $this->deleteJson("/api/brands/{$brand->id}")->assertForbidden();
    }

    public function test_admin_sets_logo_and_website(): void
    {
        $admin = User::factory()->create()->forceFill(['is_admin' => true]);
        $this->actingAs($admin, 'api');

        $id = $this->postJson('/api/brands', ['name' => 'Acme', 'logo' => "/uploads/{$admin->id}/abc123.png", 'website' => 'https://acme.test'])
            ->assertCreated()->json('id');
        $this->postJson('/api/brands', ['name' => 'Acme'])->assertUnprocessable();

        $this->putJson("/api/brands/$id", ['name' => 'Acme', 'logo' => 'https://evil.test/x.png'])->assertUnprocessable();
        $this->putJson("/api/brands/$id", ['name' => 'Acme', 'logo' => '/images/brands/../x.png'])->assertUnprocessable();
        $this->putJson("/api/brands/$id", ['name' => 'Acme', 'logo' => '/images/brands/cisco.png'])->assertOk();
        $this->putJson("/api/brands/$id", ['name' => 'Acme', 'logo' => null])->assertOk()->assertJsonPath('logo', null);
        $this->deleteJson("/api/brands/$id")->assertNoContent();
    }
}
