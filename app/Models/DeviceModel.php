<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A product in the catalog. If `user_id` is empty it belongs to the main list (everyone sees it, only
 * administrators edit it); otherwise it is a product that user added themselves (only they see and edit it).
 */
class DeviceModel extends Model
{
    /** Catalog sections. */
    public const KINDS = [
        'switch', 'router', 'firewall', 'modem', 'wan',
        'ap', 'camera', 'nvr', 'phone', 'pbx', 'server', 'pc', 'iot', 'other',
    ];

    public const PORT_KINDS = ['rj45', 'sfp', 'sfp+', 'wan'];

    public const PORT_SPEEDS = ['100M', '1G', '2.5G', '5G', '10G', '25G', '40G', '50G', '100G', '200G', '400G'];

    protected $fillable = ['kind', 'vendor', 'model', 'description', 'ports', 'poe_budget', 'datasheet_url', 'image'];

    protected function casts(): array
    {
        return ['ports' => 'array', 'poe_budget' => 'integer'];
    }
}
