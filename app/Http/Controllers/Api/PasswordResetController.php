<?php

namespace App\Http\Controllers\Api;

use App\Auth\LoginThrottle;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;

/**
 * "Forgot password": emails a single-use link (valid for 60 minutes) that opens the reset form
 * in the app (/reset-password). Mail delivery uses the MAIL_* settings in .env.
 */
class PasswordResetController extends Controller
{
    public function send(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email']]);
        $email = mb_strtolower($data['email']);

        // Disabled accounts get no link; their administrator has to re-enable them first.
        $user = User::where('email', $email)->first();
        if ($user && ! $user->isDisabled()) {
            Password::sendResetLink(['email' => $email]);
        }

        // Same answer whether or not the address exists, so the form cannot be used to find accounts.
        return response()->json(['ok' => true]);
    }

    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:8', 'max:255', 'confirmed'],
        ]);
        $data['email'] = mb_strtolower($data['email']);

        $status = Password::reset($data, function (User $user, string $password) {
            $user->password = $password;
            $user->save();
            // A successful reset also lifts any failed-login lock on the address.
            app(LoginThrottle::class)->clear($user->email);
        });

        if ($status !== Password::PASSWORD_RESET) {
            return response()->json(['error' => 'invalid_token'], 422);
        }

        return response()->json(['ok' => true]);
    }
}
