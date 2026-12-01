<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Tek sayfalık arayüz: /api dışındaki her adres React uygulamasını yükleyen Blade sayfasını döndürür.
Route::fallback(function (Request $request) {
    // Bilinmeyen API adresleri HTML değil 404 dönmeli.
    // Var olmayan resim ya da derleme dosyası da öyle (ör. silinmiş bir fotoğraf).
    abort_if($request->is('api', 'api/*', 'uploads/*', 'build/*'), 404);

    return view('app');
});
