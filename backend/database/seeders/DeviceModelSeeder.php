<?php

namespace Database\Seeders;

use App\Models\DeviceModel;
use Illuminate\Database\Seeder;

/** Ortak cihaz kataloğunu database/data/device-models.json dosyasından yükler; tekrar çalıştırılabilir. */
class DeviceModelSeeder extends Seeder
{
    public function run(): void
    {
        $rows = json_decode(
            file_get_contents(database_path('data/device-models.json')),
            associative: true,
            flags: JSON_THROW_ON_ERROR,
        );

        foreach ($rows as $row) {
            $model = DeviceModel::firstOrNew([
                'user_id' => null,
                'vendor' => $row['vendor'],
                'model' => $row['model'],
            ]);
            $model->fill(['kind' => $row['kind'], 'ports' => $row['ports']])->save();
        }
    }
}
