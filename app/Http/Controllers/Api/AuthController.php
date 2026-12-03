<?php

namespace App\Http\Controllers\Api;

use App\Auth\LoginThrottle;
use App\Http\Controllers\Controller;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use PHPOpenSourceSaver\JWTAuth\Exceptions\JWTException;

class AuthController extends Controller
{
    /**
     * Bcrypt hash of a random string: checked against when the address is unknown, so a wrong
     * address takes as long to answer as a wrong password.
     */
    private const DUMMY_HASH = '$2y$12$Q2v0c1Z1bE5xYk9nR3p4UeQ8tF9yWJt0oD5zK6vX1mN2bL3cH4dGu';

    public function login(Request $request, LoginThrottle $throttle): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);
        $email = mb_strtolower(trim($credentials['email']));
        $ip = (string) $request->ip();

        // While locked, even the right password is refused.
        if ($lock = $throttle->lock($email, $ip)) {
            return $this->lockedResponse($lock);
        }

        $user = User::where('email', $email)->first();
        $valid = Hash::check($credentials['password'], $user->password ?? self::DUMMY_HASH);

        if (! $user || ! $valid) {
            // Unknown addresses are counted like real ones, so the answer does not reveal accounts.
            $result = $throttle->fail($email, $ip);
            if ($result['lock']) {
                return $this->lockedResponse($result['lock']);
            }

            return response()->json([
                'error' => 'invalid_credentials',
                'remaining_attempts' => $result['remaining'],
            ], 401);
        }

        $throttle->succeed($email, $ip);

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

    /** Replaces an expired access token with a new one if still within the refresh window (JWT_REFRESH_TTL). */
    public function refresh(): JsonResponse
    {
        try {
            $token = auth('api')->refresh();
        } catch (JWTException) {
            return response()->json(['error' => 'token_invalid'], 401);
        }

        // The guard still holds the old token from the request; resolve the user with the new one.
        auth('api')->setToken($token);

        // A token whose user was deleted is not refreshed: otherwise the client gets 401 from /me
        // with every new token and loops on refreshing forever.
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

    /** @param array{scope: string, until: CarbonInterface} $lock */
    private function lockedResponse(array $lock): JsonResponse
    {
        return response()->json([
            // "ip_locked": too many failures from this connection; otherwise the address is locked.
            'error' => $lock['scope'] === 'ip' ? 'ip_locked' : 'account_locked',
            'locked_until' => $lock['until']->toIso8601String(),
        ], 423);
    }
}
