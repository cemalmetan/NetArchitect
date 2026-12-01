<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Tek sayfalık arayüz: /api dışındaki her adres derlenmiş React uygulamasını döndürür.
// Dosyalar "cd frontend && npm run build" ile public/spa altına üretilir.
Route::fallback(function (Request $request) {
    // Bilinmeyen API adresleri HTML değil 404 dönmeli.
    abort_if($request->is('api', 'api/*'), 404);

    $index = public_path('spa/index.html');

    if (! is_file($index)) {
        return response(
            "Arayüz henüz derlenmemiş. frontend klasöründe 'npm run build' çalıştırın.\n".
            "The frontend is not built yet. Run 'npm run build' in the frontend folder.\n",
            503,
            ['Content-Type' => 'text/plain; charset=utf-8'],
        );
    }

    return response()->file($index, ['Cache-Control' => 'no-cache']);
});
