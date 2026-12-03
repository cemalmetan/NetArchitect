<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BrandController;
use App\Http\Controllers\Api\DeviceModelController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\UploadController;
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
    Route::apiResource('device-models', DeviceModelController::class)->only(['index', 'store', 'update', 'destroy']);
    Route::apiResource('brands', BrandController::class)->only(['index', 'store', 'update', 'destroy']);

    Route::put('profile', [ProfileController::class, 'update']);
    Route::put('profile/password', [ProfileController::class, 'password'])->middleware('throttle:10,1');
    Route::post('uploads', [UploadController::class, 'store'])->middleware('throttle:60,1');
    Route::delete('uploads/{file}', [UploadController::class, 'destroy']);
});
