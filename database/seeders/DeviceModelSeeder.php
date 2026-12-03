<?php

namespace Database\Seeders;

use App\Models\DeviceModel;
use Illuminate\Database\Seeder;

/**
 * Ana listeyi (ortak katalog) database/data/device-models.json dosyasından yükler. Tekrar
 * çalıştırılabilir: aynı marka + modelli ana liste ürünü güncellenir, yenisi eklenir. Arayüzden
 * eklenmiş ana liste ürünlerine ve kullanıcı ürünlerine dokunulmaz.
 */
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
            $model->fill([
                'kind' => $row['kind'],
                'ports' => $row['ports'],
                'description' => $row['description'] ?? null,
                'poe_budget' => $row['poe_budget'] ?? null,
                'datasheet_url' => $row['datasheet_url'] ?? null,
            ])->save();
        }
    }
}
