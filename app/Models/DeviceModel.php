<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeviceModel extends Model
{
    public const KINDS = ['switch', 'firewall', 'router', 'modem', 'wan', 'ap', 'camera', 'phone'];

    public const PORT_KINDS = ['rj45', 'sfp', 'sfp+', 'wan'];

    protected $fillable = ['kind', 'vendor', 'model', 'ports'];

    protected function casts(): array
    {
        return ['ports' => 'array'];
    }
}
