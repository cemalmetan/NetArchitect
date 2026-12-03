<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Failed-login counters move from the user record to their own table (see App\Auth\LoginThrottle):
 * locks now apply per email + IP, per IP and per account, so a stranger can no longer lock a user
 * out for hours just by typing wrong passwords for their address.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('login_throttles', function (Blueprint $table) {
            $table->id();
            // "pair:<hash of email|ip>", "ip:<ip>" or "account:<email>".
            $table->string('key', 191)->unique();
            // Set for pair and account counters, so unlocking a user clears every IP at once.
            $table->string('email')->nullable()->index();
            $table->unsignedInteger('attempts')->default(0);
            $table->timestamp('first_failed_at');
            $table->timestamp('locked_until')->nullable();
            $table->timestamps();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['failed_login_attempts', 'locked_until']);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->unsignedTinyInteger('failed_login_attempts')->default(0);
            $table->timestamp('locked_until')->nullable();
        });

        Schema::dropIfExists('login_throttles');
    }
};
