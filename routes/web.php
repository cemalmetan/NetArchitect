<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Single-page UI: every address outside /api returns the Blade page that loads the React app.
Route::fallback(function (Request $request) {
    // Unknown API addresses must return 404, not HTML.
    // So must a missing image or build file (e.g. a deleted photo).
    abort_if($request->is('api', 'api/*', 'uploads/*', 'build/*'), 404);

    return view('app');
});
