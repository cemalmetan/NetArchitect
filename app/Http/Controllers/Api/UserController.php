<?php

namespace App\Http\Controllers\Api;

use App\Auth\LoginThrottle;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * User management for administrators: list, add, edit, set a new password, unlock, disable /
 * re-enable and grant or remove administrator rights. Users are disabled rather than deleted so
 * their projects are never lost by accident.
 */
class UserController extends Controller
{
    public function __construct(private LoginThrottle $throttle) {}

    public function index(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);

        $users = User::withCount('projects')->orderBy('name')->get();

        return response()->json($users->map(fn (User $user) => $this->present($user)));
    }

    public function store(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'min:8', 'max:255'],
            'is_admin' => ['sometimes', 'boolean'],
        ]);

        $user = User::create([
            'name' => $data['name'],
            'email' => mb_strtolower($data['email']),
            'password' => $data['password'],
        ]);
        $user->forceFill(['is_admin' => $data['is_admin'] ?? false])->save();

        return response()->json($this->present($user->loadCount('projects')), 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'email' => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['sometimes', 'nullable', 'string', 'min:8', 'max:255'],
            'is_admin' => ['sometimes', 'boolean'],
            'disabled' => ['sometimes', 'boolean'],
            'unlock' => ['sometimes', 'boolean'],
        ]);

        $self = $request->user()->is($user);
        $losesAdmin = ($data['is_admin'] ?? true) === false || ($data['disabled'] ?? false) === true;

        // An administrator cannot lock themselves out, and there is always one active administrator.
        if ($self && $losesAdmin) {
            throw ValidationException::withMessages(['user' => 'You cannot remove your own administrator rights or disable your own account.']);
        }
        if ($user->is_admin && $losesAdmin && $this->activeAdmins() <= 1) {
            throw ValidationException::withMessages(['user' => 'At least one active administrator is required.']);
        }

        if (isset($data['name'])) {
            $user->name = $data['name'];
        }
        if (isset($data['email'])) {
            $user->email = mb_strtolower($data['email']);
        }
        if (! empty($data['password'])) {
            $user->password = $data['password'];
        }
        if (array_key_exists('is_admin', $data)) {
            $user->forceFill(['is_admin' => $data['is_admin']]);
        }
        if (array_key_exists('disabled', $data)) {
            $user->forceFill(['disabled_at' => $data['disabled'] ? ($user->disabled_at ?? now()) : null]);
        }
        $user->save();
        // A new password or an explicit unlock lifts failed-login locks on the address, from every IP.
        if (! empty($data['unlock']) || ! empty($data['password'])) {
            $this->throttle->clear($user->email);
        }

        return response()->json($this->present($user->loadCount('projects')));
    }

    private function ensureAdmin(Request $request): void
    {
        abort_unless($request->user()->is_admin, 403, 'Only administrators can manage users.');
    }

    private function activeAdmins(): int
    {
        return User::where('is_admin', true)->whereNull('disabled_at')->count();
    }

    /** @return array<string, mixed> */
    private function present(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'is_admin' => (bool) $user->is_admin,
            'disabled' => $user->isDisabled(),
            'locked_until' => $this->throttle->lockedUntil($user->email)?->toIso8601String(),
            'projects_count' => $user->projects_count ?? 0,
            'created_at' => $user->created_at?->toIso8601String(),
        ];
    }
}
