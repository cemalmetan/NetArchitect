<?php

namespace Database\Seeders;

use App\Models\Brand;
use App\Models\DeviceModel;
use Illuminate\Database\Seeder;

/**
 * Ana listedeki her marka için bir marka kaydı açar; bilinen web adreslerini ve uygulamayla gelen
 * logoları doldurur. Tekrar çalıştırılabilir; yönetici tarafından girilmiş logo ve adreslere dokunmaz.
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

    /** Uygulamayla gelen logolar (public/images/brands; kaynakları oradaki README'de). */
    private const LOGOS = [
        'Cisco' => 'cisco.png',
        'Dahua' => 'dahua.png',
        'Fortinet' => 'fortinet.png',
        'Grandstream' => 'grandstream.png',
        'Hikvision' => 'hikvision.png',
        'HPE Aruba' => 'hpe-aruba.png',
        'MikroTik' => 'mikrotik.png',
        'Netgate' => 'netgate.png',
        'Ruijie' => 'ruijie.svg',
        'Synology' => 'synology.png',
        'TP-Link' => 'tp-link.png',
        'Ubiquiti' => 'ubiquiti.png',
        'Yealink' => 'yealink.png',
    ];

    public function run(): void
    {
        $vendors = DeviceModel::whereNull('user_id')->where('vendor', '!=', 'Generic')->distinct()->pluck('vendor');
        foreach ($vendors as $vendor) {
            $brand = Brand::firstOrCreate(['name' => $vendor]);
            if ($brand->website === null && isset(self::WEBSITES[$vendor])) {
                $brand->website = self::WEBSITES[$vendor];
            }
            if ($brand->logo === null && isset(self::LOGOS[$vendor])) {
                $brand->logo = '/images/brands/'.self::LOGOS[$vendor];
            }
            $brand->save();
        }
    }
}
