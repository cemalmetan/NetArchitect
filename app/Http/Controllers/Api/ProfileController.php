<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** Kullanıcının kendi bilgileri ve çıktılarda kullanılan firma bilgileri. */
class ProfileController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'phone' => ['nullable', 'string', 'max:40'],
            'title' => ['nullable', 'string', 'max:120'],
            'company_name' => ['nullable', 'string', 'max:160'],
            'company_address' => ['nullable', 'string', 'max:500'],
            'company_phone' => ['nullable', 'string', 'max:40'],
            'company_email' => ['nullable', 'email', 'max:160'],
            'company_website' => ['nullable', 'string', 'max:255'],
            'company_tax' => ['nullable', 'string', 'max:160'],
            // Logo yalnızca kullanıcının kendi yükleme klasöründen olabilir.
            'company_logo' => ['nullable', 'string', 'max:300', 'regex:#^/uploads/'.$user->id.'/[A-Za-z0-9]+\.(png|jpe?g|webp|gif)$#'],
        ]);

        $user->forceFill($data)->save();

        return response()->json($user->fresh());
    }

    public function password(Request $request): JsonResponse
    {
        $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);

        $user = $request->user();
        if (! Hash::check($request->string('current_password'), $user->password)) {
            throw ValidationException::withMessages(['current_password' => __('auth.password')]);
        }

        $user->forceFill(['password' => $request->string('password')])->save();

        return response()->json(null, 204);
    }
}
