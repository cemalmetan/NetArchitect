<?php

namespace Tests\Feature;

use App\Models\DeviceModel;
use Database\Seeders\DeviceModelSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeviceModelSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_seeding_twice_does_not_duplicate_products(): void
    {
        $this->seed(DeviceModelSeeder::class);
        $count = DeviceModel::count();

        $this->seed(DeviceModelSeeder::class);

        $this->assertSame($count, DeviceModel::count());
    }

    public function test_old_turkish_generic_names_are_renamed_in_place(): void
    {
        $old = DeviceModel::forceCreate([
            'user_id' => null, 'kind' => 'other', 'vendor' => 'Generic', 'model' => 'Ağ yazıcısı',
            'ports' => [['prefix' => '', 'count' => 1, 'kind' => 'rj45']],
        ]);

        $this->seed(DeviceModelSeeder::class);

        $this->assertSame('Network printer', $old->fresh()->model);
        $this->assertSame(1, DeviceModel::where('model', 'Network printer')->count());
        $this->assertSame(0, DeviceModel::where('model', 'like', '%yazıcı%')->count());
    }
}
