<?php

use App\Http\Middleware\EnsureUserIsActive;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Disabled accounts are refused on every authenticated request (see EnsureUserIsActive).
        $middleware->alias(['active' => EnsureUserIsActive::class]);

        // Behind a reverse proxy or load balancer, list its address(es) in TRUSTED_PROXIES (or "*")
        // so the client's real IP is used — login limits are counted per IP.
        if ($proxies = env('TRUSTED_PROXIES')) {
            $middleware->trustProxies(at: $proxies === '*' ? '*' : array_map('trim', explode(',', $proxies)));
        }

        // Proje belgesi olduğu gibi saklanmalı: varsayılan ara katmanlar boş metinleri null'a
        // çevirir ve metinlerin başındaki / sonundaki boşluğu kırpar; bu, belgedeki boş alanları
        // bozar ve notlardaki satır sonlarını siler.
        $isProjectDocument = fn (Request $request): bool => $request->is('api/projects', 'api/projects/*');
        $middleware->convertEmptyStringsToNull(except: [$isProjectDocument]);
        $middleware->trimStrings(except: [$isProjectDocument]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
