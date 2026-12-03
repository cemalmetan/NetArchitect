<?php

namespace Tests\Feature;

use App\Models\DeviceModel;
use App\Models\User;
use Database\Seeders\DeviceModelSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProjectApiTest extends TestCase
{
    use RefreshDatabase;

    private const DATA = [
        'vlans' => [['id' => 1022, 'name' => 'Kamera', 'color' => '#ea580c']],
        'nodes' => [['id' => 'n1', 'position' => ['x' => 0, 'y' => 0], 'data' => ['name' => 'CORE']]],
        'edges' => [],
        'locations' => [['id' => 'l1', 'type' => 'location', 'data' => ['name' => 'Restoran']]],
        'items' => [['id' => 'i1', 'locationId' => 'l1', 'group' => 'camera', 'name' => 'KAM-01']],
        'rules' => [['id' => 'r1', 'text' => 'VLAN 1022 sadece fiber 2']],
        'tasks' => [['id' => 't1', 'text' => 'Fiber 2 bağla', 'done' => true]],
    ];

    public function test_projects_require_authentication(): void
    {
        $this->getJson('/api/projects')->assertUnauthorized();
    }

    public function test_user_can_create_update_and_read_a_project(): void
    {
        $this->actingAs(User::factory()->create(), 'api');

        $id = $this->postJson('/api/projects', ['name' => 'Otel'])
            ->assertCreated()
            ->assertJsonPath('data.nodes', [])
            ->json('id');

        $this->putJson("/api/projects/$id", ['data' => self::DATA])->assertOk();

        $this->getJson("/api/projects/$id")
            ->assertOk()
            ->assertJsonPath('name', 'Otel')
            ->assertJsonPath('data.vlans.0.id', 1022)
            ->assertJsonPath('data.nodes.0.data.name', 'CORE')
            ->assertJsonPath('data.locations.0.data.name', 'Restoran')
            ->assertJsonPath('data.items.0.name', 'KAM-01')
            ->assertJsonPath('data.rules.0.text', 'VLAN 1022 sadece fiber 2')
            ->assertJsonPath('data.tasks.0.done', true);

        $this->getJson('/api/projects')->assertOk()->assertJsonCount(1);
    }

    public function test_project_data_is_encrypted_at_rest(): void
    {
        $user = User::factory()->create();
        $data = self::DATA;
        $data['nodes'][0]['data']['password'] = 'cok-gizli-parola';
        $project = $user->projects()->create(['name' => 'Otel', 'data' => $data]);

        $raw = DB::table('projects')->where('id', $project->id)->value('data');

        $this->assertStringNotContainsString('cok-gizli-parola', $raw);
        $this->assertStringNotContainsString('CORE', $raw);
        $this->assertSame('cok-gizli-parola', $project->fresh()->data['nodes'][0]['data']['password']);
    }

    public function test_empty_strings_and_whitespace_in_the_document_are_preserved(): void
    {
        $this->actingAs(User::factory()->create(), 'api');
        $data = self::DATA;
        $data['nodes'][0]['data']['note'] = '';
        $data['nodes'][0]['data']['ip'] = '';
        $data['rules'][0]['text'] = "  girintili satır\n";

        $id = $this->postJson('/api/projects', ['name' => 'Otel', 'data' => $data])->assertCreated()->json('id');

        // Empty strings must not become null, and leading / trailing whitespace must not be trimmed.
        $this->getJson("/api/projects/$id")
            ->assertJsonPath('data.nodes.0.data.note', '')
            ->assertJsonPath('data.nodes.0.data.ip', '')
            ->assertJsonPath('data.rules.0.text', "  girintili satır\n");
    }

    public function test_data_must_contain_all_three_lists(): void
    {
        $this->actingAs(User::factory()->create(), 'api');

        $this->postJson('/api/projects', ['name' => 'X', 'data' => ['nodes' => []]])
            ->assertUnprocessable();
    }

    public function test_user_cannot_touch_another_users_project(): void
    {
        $owner = User::factory()->create();
        $project = $owner->projects()->create(['name' => 'Gizli', 'data' => self::DATA]);

        $this->actingAs(User::factory()->create(), 'api');

        $this->getJson("/api/projects/{$project->id}")->assertNotFound();
        $this->putJson("/api/projects/{$project->id}", ['name' => 'Ele geçirildi'])->assertNotFound();
        $this->deleteJson("/api/projects/{$project->id}")->assertNotFound();
        $this->getJson('/api/projects')->assertJsonCount(0);

        $this->assertSame('Gizli', $project->fresh()->name);
    }

    public function test_catalog_lists_shared_and_own_models_only(): void
    {
        $this->seed(DeviceModelSeeder::class);
        $shared = DeviceModel::count();

        $other = User::factory()->create();
        $this->actingAs($other, 'api');
        $this->postJson('/api/device-models', [
            'kind' => 'switch', 'vendor' => 'Acme', 'model' => 'Private-8',
            'ports' => [['prefix' => '', 'count' => 8, 'kind' => 'rj45']],
        ])->assertCreated();

        $this->actingAs(User::factory()->create(), 'api');
        $this->getJson('/api/device-models')->assertOk()->assertJsonCount($shared);

        $this->actingAs($other, 'api');
        $this->getJson('/api/device-models')->assertJsonCount($shared + 1);
    }

    public function test_shared_catalog_models_cannot_be_deleted_by_regular_users(): void
    {
        $this->seed(DeviceModelSeeder::class);
        $this->actingAs(User::factory()->create(), 'api');

        $this->deleteJson('/api/device-models/'.DeviceModel::first()->id)->assertForbidden();
    }

    public function test_seeder_is_idempotent(): void
    {
        $this->seed(DeviceModelSeeder::class);
        $count = DeviceModel::count();
        $this->seed(DeviceModelSeeder::class);

        $this->assertSame($count, DeviceModel::count());
    }
}
