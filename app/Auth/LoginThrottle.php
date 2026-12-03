<?php

namespace App\Auth;

use Carbon\CarbonInterface;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Lottery;

/**
 * Failed-login limits. Three independent counters, each with its own window and lock:
 *
 * - pair (email + IP): 3 failures within 3 hours lock that address from that IP for 3 hours.
 *   The real owner signing in from another connection is not affected.
 * - ip: 20 failures from one IP (any addresses) within an hour block that IP for an hour —
 *   stops guessing across many accounts.
 * - account: 10 failures from any IPs within 15 minutes lock the address for 15 minutes —
 *   slows down attacks spread over many IPs while keeping any lock-out of the owner short.
 *
 * Unknown addresses are counted exactly like real ones, so the answers do not reveal which
 * accounts exist. A successful sign-in clears the pair counter; an administrator unlocking the
 * user, a password reset or the netarchitect:user command clears every counter of that address.
 */
class LoginThrottle
{
    /** @var array<string, array{max: int, window: int, lock: int}> window and lock in seconds */
    public const RULES = [
        'pair' => ['max' => 3, 'window' => 3 * 3600, 'lock' => 3 * 3600],
        'ip' => ['max' => 20, 'window' => 3600, 'lock' => 3600],
        'account' => ['max' => 10, 'window' => 15 * 60, 'lock' => 15 * 60],
    ];

    /**
     * The active lock that blocks this attempt, if any.
     *
     * @return array{scope: string, until: CarbonInterface}|null
     */
    public function lock(string $email, string $ip): ?array
    {
        foreach ($this->keys($email, $ip) as $scope => [$key]) {
            $until = DB::table('login_throttles')->where('key', $key)->value('locked_until');
            if ($until !== null && Date::parse($until)->isFuture()) {
                return ['scope' => $scope, 'until' => Date::parse($until)];
            }
        }

        return null;
    }

    /**
     * Records a failed attempt. Returns the lock it caused, or the attempts left for this
     * address from this IP.
     *
     * @return array{lock: array{scope: string, until: CarbonInterface}|null, remaining: int}
     */
    public function fail(string $email, string $ip): array
    {
        $now = Date::now();
        $lock = null;
        $remaining = self::RULES['pair']['max'];

        foreach ($this->keys($email, $ip) as $scope => [$key, $owner]) {
            $rule = self::RULES[$scope];
            $row = DB::table('login_throttles')->where('key', $key)->first();

            // A counter whose window has passed (and is not locked) starts again.
            $expired = $row === null
                || (Date::parse($row->first_failed_at)->addSeconds($rule['window'])->lte($now)
                    && ($row->locked_until === null || Date::parse($row->locked_until)->isPast()));
            $attempts = $expired ? 1 : $row->attempts + 1;

            $lockedUntil = null;
            if ($attempts >= $rule['max']) {
                $lockedUntil = $now->copy()->addSeconds($rule['lock']);
                $lock ??= ['scope' => $scope, 'until' => $lockedUntil];
            }

            DB::table('login_throttles')->updateOrInsert(['key' => $key], [
                'email' => $owner,
                // After a lock the counter starts again, so the next lock needs a full set of failures.
                'attempts' => $lockedUntil ? 0 : $attempts,
                'first_failed_at' => $expired || $lockedUntil ? $now : $row->first_failed_at,
                'locked_until' => $lockedUntil,
                'created_at' => $row->created_at ?? $now,
                'updated_at' => $now,
            ]);

            if ($scope === 'pair') {
                $remaining = max(0, $rule['max'] - $attempts);
            }
        }

        $this->prune();

        return ['lock' => $lock, 'remaining' => $remaining];
    }

    /** A successful sign-in forgets the failures of this address from this IP. */
    public function succeed(string $email, string $ip): void
    {
        DB::table('login_throttles')->where('key', $this->keys($email, $ip)['pair'][0])->delete();
    }

    /** Lifts every lock and counter of this address (all IPs). */
    public function clear(string $email): void
    {
        DB::table('login_throttles')->where('email', $this->normalize($email))->delete();
    }

    /** Latest active lock on this address (from any IP), for the administrator's user list. */
    public function lockedUntil(string $email): ?CarbonInterface
    {
        $until = DB::table('login_throttles')
            ->where('email', $this->normalize($email))
            ->where('locked_until', '>', Date::now())
            ->max('locked_until');

        return $until === null ? null : Date::parse($until);
    }

    /** @return array<string, array{0: string, 1: string|null}> scope => [key, email stored with it] */
    private function keys(string $email, string $ip): array
    {
        $email = $this->normalize($email);

        return [
            'pair' => ['pair:'.hash('sha256', $email.'|'.$ip), $email],
            'ip' => ['ip:'.$ip, null],
            'account' => ['account:'.hash('sha256', $email), $email],
        ];
    }

    private function normalize(string $email): string
    {
        return mb_strtolower(trim($email));
    }

    /** Now and then, delete counters that are neither locked nor inside any window. */
    private function prune(): void
    {
        Lottery::odds(1, 50)->winner(function () {
            $longest = max(array_column(self::RULES, 'window'));
            DB::table('login_throttles')
                ->where('first_failed_at', '<', Date::now()->subSeconds($longest))
                ->where(fn ($q) => $q->whereNull('locked_until')->orWhere('locked_until', '<', Date::now()))
                ->delete();
        })->choose();
    }
}
