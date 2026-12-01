<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Project extends Model
{
    protected $fillable = ['name', 'data'];

    protected function casts(): array
    {
        // Belge cihaz giriş bilgisi notlarını içerebilir; veritabanında APP_KEY ile şifreli durur.
        return ['data' => 'encrypted:array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
