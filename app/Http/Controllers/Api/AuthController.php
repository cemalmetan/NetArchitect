<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use PHPOpenSourceSaver\JWTAuth\Exceptions\JWTException;

class AuthController extends Controller
{
    /** Kilitlenmeden önce izin verilen hatalı giriş sayısı. */
    public const MAX_ATTEMPTS = 3;

    /** Kilit süresi (saat). */
    public const LOCK_HOURS = 3;

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $credentials['email'])->first();

        if ($user?->isLocked()) {
            return $this->lockedResponse($user);
        }

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            if ($user) {
                $user->failed_login_attempts++;

                if ($user->failed_login_attempts >= self::MAX_ATTEMPTS) {
                    $user->failed_login_attempts = 0;
                    $user->locked_until = now()->addHours(self::LOCK_HOURS);
                    $user->save();

                    return $this->lockedResponse($user);
                }

                $user->save();
            }

            return response()->json([
                'error' => 'invalid_credentials',
                'remaining_attempts' => $user
                    ? self::MAX_ATTEMPTS - $user->failed_login_attempts
                    : null,
            ], 401);
        }

        $user->forceFill(['failed_login_attempts' => 0, 'locked_until' => null])->save();

        // Checked only after a correct password, so strangers cannot learn which accounts are disabled.
        if ($user->isDisabled()) {
            return response()->json(['error' => 'account_disabled'], 403);
        }

        return $this->tokenResponse(auth('api')->login($user));
    }

    public function me(): JsonResponse
    {
        return response()->json(auth('api')->user());
    }

    /** Süresi dolmuş erişim token'ını, yenileme süresi (JWT_REFRESH_TTL) içindeyse yenisiyle değiştirir. */
    public function refresh(): JsonResponse
    {
        try {
            $token = auth('api')->refresh();
        } catch (JWTException) {
            return response()->json(['error' => 'token_invalid'], 401);
        }

        // Guard hâlâ istekteki eski token'ı tutuyor; kullanıcıyı yenisiyle çöz.
        auth('api')->setToken($token);

        // Kullanıcısı silinmiş token yenilenmez: aksi halde istemci her yeni token'la /me'den
        // yine 401 alıp sonsuz yenileme döngüsüne girer.
        // A disabled account cannot extend its session either.
        if (! auth('api')->user() || auth('api')->user()->isDisabled()) {
            auth('api')->invalidate();

            return response()->json(['error' => 'token_invalid'], 401);
        }

        return $this->tokenResponse($token);
    }

    public function logout(): JsonResponse
    {
        auth('api')->logout();

        return response()->json(['ok' => true]);
    }

    private function tokenResponse(string $token): JsonResponse
    {
        return response()->json([
            'access_token' => $token,
            'token_type' => 'bearer',
            'expires_in' => auth('api')->factory()->getTTL() * 60,
            'user' => auth('api')->user(),
        ]);
    }

    private function lockedResponse(User $user): JsonResponse
    {
        return response()->json([
            'error' => 'account_locked',
            'locked_until' => $user->locked_until->toIso8601String(),
        ], 423);
    }
}
