<?php

namespace Database\Seeders;

use App\Models\Brand;
use App\Models\DeviceModel;
use Illuminate\Database\Seeder;

/**
 * Ana listedeki her marka için bir marka kaydı açar ve bilinen web adreslerini doldurur.
 * Tekrar çalıştırılabilir; yönetici tarafından girilmiş logo ve adreslere dokunmaz.
 */
class BrandSeeder extends Seeder
{
    private const WEBSITES = [
        'Cisco' => 'https://www.cisco.com',
        'Dahua' => 'https://www.dahuasecurity.com',
        'Fortinet' => 'https://www.fortinet.com',
        'Grandstream' => 'https://www.grandstream.com',
        'Hikvision' => 'https://www.hikvision.com',
        'HPE Aruba' => 'https://www.arubanetworks.com',
        'MikroTik' => 'https://mikrotik.com',
        'Netgate' => 'https://www.netgate.com',
        'Ruijie' => 'https://www.ruijie.com',
        'Synology' => 'https://www.synology.com',
        'TP-Link' => 'https://www.tp-link.com',
        'Ubiquiti' => 'https://www.ui.com',
        'Yealink' => 'https://www.yealink.com',
    ];

    public function run(): void
    {
        $vendors = DeviceModel::whereNull('user_id')->where('vendor', '!=', 'Generic')->distinct()->pluck('vendor');
        foreach ($vendors as $vendor) {
            $brand = Brand::firstOrCreate(['name' => $vendor]);
            if ($brand->website === null && isset(self::WEBSITES[$vendor])) {
                $brand->update(['website' => self::WEBSITES[$vendor]]);
            }
        }
    }
}
