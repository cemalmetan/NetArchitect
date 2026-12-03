<?php

namespace Tests\Feature;

use App\Models\DeviceModel;
use App\Models\User;
use Database\Seeders\DeviceModelSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CatalogApiTest extends TestCase
{
    use RefreshDatabase;

    private const PRODUCT = [
        'kind' => 'camera',
        'vendor' => 'Acme',
        'model' => 'CAM-4MP',
        'description' => 'Dome',
        'ports' => [['prefix' => 'ETH', 'count' => 1, 'kind' => 'rj45', 'speed' => '100M', 'poe' => true]],
        'poe_budget' => null,
        'datasheet_url' => 'https://example.com/cam.pdf',
    ];

    private function admin(): User
    {
        return User::factory()->create()->forceFill(['is_admin' => true]);
    }

    public function test_master_list_seeds_every_section(): void
    {
        $this->seed(DeviceModelSeeder::class);

        foreach (['switch', 'router', 'firewall', 'modem', 'ap', 'camera', 'nvr', 'phone', 'pbx', 'server'] as $kind) {
            $this->assertTrue(DeviceModel::whereNull('user_id')->where('kind', $kind)->exists(), "Ana listede $kind yok");
        }
    }

    public function test_user_adds_edits_and_deletes_own_product(): void
    {
        $this->actingAs(User::factory()->create(), 'api');

        $id = $this->postJson('/api/device-models', self::PRODUCT)
            ->assertCreated()
            ->assertJsonPath('user_id', fn ($v) => $v !== null)
            ->assertJsonPath('ports.0.poe', true)
            ->json('id');

        $this->putJson("/api/device-models/$id", [...self::PRODUCT, 'model' => 'CAM-8MP'])
            ->assertOk()
            ->assertJsonPath('model', 'CAM-8MP');

        $this->deleteJson("/api/device-models/$id")->assertNoContent();
    }

    public function test_regular_user_cannot_add_to_or_edit_the_master_list(): void
    {
        $this->seed(DeviceModelSeeder::class);
        $this->actingAs(User::factory()->create(), 'api');

        $this->postJson('/api/device-models', [...self::PRODUCT, 'shared' => true])->assertForbidden();
        $shared = DeviceModel::whereNull('user_id')->first();
        $this->putJson("/api/device-models/{$shared->id}", self::PRODUCT)->assertForbidden();
        $this->assertNotSame('CAM-4MP', $shared->fresh()->model);
    }

    public function test_admin_manages_the_master_list(): void
    {
        $this->actingAs($this->admin(), 'api');

        $id = $this->postJson('/api/device-models', [...self::PRODUCT, 'shared' => true])
            ->assertCreated()
            ->assertJsonPath('user_id', null)
            ->json('id');

        $this->putJson("/api/device-models/$id", [...self::PRODUCT, 'vendor' => 'Acme Corp'])->assertOk();

        // Başka bir kullanıcı ana liste ürününü görür.
        $this->actingAs(User::factory()->create(), 'api');
        $this->getJson('/api/device-models')->assertJsonFragment(['vendor' => 'Acme Corp']);
    }

    public function test_products_of_other_users_are_invisible_and_untouchable(): void
    {
        $owner = User::factory()->create();
        $this->actingAs($owner, 'api');
        $id = $this->postJson('/api/device-models', self::PRODUCT)->json('id');

        $this->actingAs($this->admin(), 'api');
        $this->getJson('/api/device-models')->assertJsonMissing(['model' => 'CAM-4MP']);
        $this->putJson("/api/device-models/$id", self::PRODUCT)->assertNotFound();
        $this->deleteJson("/api/device-models/$id")->assertNotFound();
    }

    public function test_validation_rejects_bad_links_images_and_speeds(): void
    {
        $this->actingAs(User::factory()->create(), 'api');

        $this->postJson('/api/device-models', [...self::PRODUCT, 'datasheet_url' => 'javascript:alert(1)'])
            ->assertJsonValidationErrors('datasheet_url');
        $this->postJson('/api/device-models', [...self::PRODUCT, 'image' => 'https://evil.example/x.png'])
            ->assertJsonValidationErrors('image');
        $this->postJson('/api/device-models', [...self::PRODUCT, 'ports' => [['prefix' => '', 'count' => 1, 'kind' => 'rj45', 'speed' => '7G']]])
            ->assertJsonValidationErrors('ports.0.speed');
    }

    public function test_me_reports_admin_flag(): void
    {
        $this->actingAs($this->admin(), 'api');
        $this->getJson('/api/auth/me')->assertJsonPath('is_admin', true);
    }
}
