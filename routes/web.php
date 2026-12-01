<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Tek sayfalık arayüz: /api dışındaki her adres React uygulamasını yükleyen Blade sayfasını döndürür.
Route::fallback(function (Request $request) {
    // Bilinmeyen API adresleri HTML değil 404 dönmeli.
    abort_if($request->is('api', 'api/*'), 404);

    return view('app');
});
