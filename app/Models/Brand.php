<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Ürün markası (üretici). Ortaktır: herkes görür, yalnızca yönetici ekler / düzenler. Ürünlere
 * adıyla bağlanır (device_models.vendor, büyük / küçük harf duyarsız).
 */
class Brand extends Model
{
    protected $fillable = ['name', 'logo', 'website'];
}
