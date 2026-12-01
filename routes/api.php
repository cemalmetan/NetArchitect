<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DeviceModelController;
use App\Http\Controllers\Api\ProjectController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('login', [AuthController::class, 'login']);
    // auth:api dışında: süresi dolmuş token, yenileme penceresi içindeyse burada yenilenir.
    Route::post('refresh', [AuthController::class, 'refresh']);

    Route::middleware('auth:api')->group(function () {
        Route::get('me', [AuthController::class, 'me']);
        Route::post('logout', [AuthController::class, 'logout']);
    });
});

Route::middleware('auth:api')->group(function () {
    Route::apiResource('projects', ProjectController::class);
    Route::apiResource('device-models', DeviceModelController::class)->only(['index', 'store', 'destroy']);
});
