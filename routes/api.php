<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BrandController;
use App\Http\Controllers\Api\DeviceModelController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\UploadController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('login', [AuthController::class, 'login']);
    // Outside auth:api: an expired token is refreshed here if it is within the refresh window.
    Route::post('refresh', [AuthController::class, 'refresh']);
    Route::post('forgot-password', [PasswordResetController::class, 'send'])->middleware('throttle:5,1');
    Route::post('reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:10,1');

    Route::middleware(['auth:api', 'active'])->group(function () {
        Route::get('me', [AuthController::class, 'me']);
        Route::post('logout', [AuthController::class, 'logout']);
    });
});

Route::middleware(['auth:api', 'active'])->group(function () {
    Route::apiResource('projects', ProjectController::class);
    Route::apiResource('device-models', DeviceModelController::class)->only(['index', 'store', 'update', 'destroy']);
    Route::apiResource('brands', BrandController::class)->only(['index', 'store', 'update', 'destroy']);

    Route::put('profile', [ProfileController::class, 'update']);
    Route::put('profile/password', [ProfileController::class, 'password'])->middleware('throttle:10,1');
    Route::post('uploads', [UploadController::class, 'store'])->middleware('throttle:60,1');
    Route::delete('uploads/{file}', [UploadController::class, 'destroy']);

    // User management (administrators only; checked in the controller).
    Route::apiResource('users', UserController::class)->only(['index', 'store', 'update']);
});
