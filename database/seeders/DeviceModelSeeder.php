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
    /** Generic products renamed to English; existing rows are renamed instead of duplicated. */
    private const RENAMED = [
        'Metro Ethernet / fiber hat' => 'Metro Ethernet / fiber line',
        'IP santral 1 LAN' => 'IP PBX 1 LAN',
        'Rack sunucu 2 × 1G + 2 × 10G + IPMI' => 'Rack server 2 × 1G + 2 × 10G + IPMI',
        'Tower sunucu 2 × 1G' => 'Tower server 2 × 1G',
        'Masaüstü PC' => 'Desktop PC',
        'IoT cihazı' => 'IoT device',
        'Ağ yazıcısı' => 'Network printer',
    ];

    public function run(): void
    {
        $rows = json_decode(
            file_get_contents(database_path('data/device-models.json')),
            associative: true,
            flags: JSON_THROW_ON_ERROR,
        );

        foreach (self::RENAMED as $old => $new) {
            $exists = DeviceModel::whereNull('user_id')->where('vendor', 'Generic')->where('model', $new)->exists();
            if (! $exists) {
                DeviceModel::whereNull('user_id')->where('vendor', 'Generic')->where('model', $old)->update(['model' => $new]);
            }
        }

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
