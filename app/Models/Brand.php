<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Product brand (manufacturer). Shared: everyone sees it, only administrators add / edit. Linked to
 * products by name (device_models.vendor, case-insensitive).
 */
class Brand extends Model
{
    protected $fillable = ['name', 'logo', 'website'];
}
