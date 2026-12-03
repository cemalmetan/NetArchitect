<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * A disabled account loses access immediately, even with a token issued before it was disabled.
 * 401 makes the client try to refresh, which is refused too, so the user lands on the login page.
 */
class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->isDisabled()) {
            return response()->json(['error' => 'account_disabled'], 401);
        }

        return $next($request);
    }
}
