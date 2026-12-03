<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Product catalog details and the administrator role.
 * - device_models: description, PoE budget, datasheet link, image. Port groups (JSON)
 *   now also carry speed and PoE information.
 * - users.is_admin: only administrators edit the main list (shared catalog). The oldest existing
 *   user is made an administrator, so whoever set up the installation can edit the main list.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('device_models', function (Blueprint $table) {
            $table->text('description')->nullable()->after('model');
            $table->unsignedSmallInteger('poe_budget')->nullable()->after('ports');
            $table->string('datasheet_url', 500)->nullable()->after('poe_budget');
            $table->string('image', 300)->nullable()->after('datasheet_url');
            $table->index('kind');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_admin')->default(false)->after('password');
        });

        $first = DB::table('users')->orderBy('id')->value('id');
        if ($first !== null) {
            DB::table('users')->where('id', $first)->update(['is_admin' => true]);
        }
    }

    public function down(): void
    {
        Schema::table('device_models', function (Blueprint $table) {
            $table->dropIndex(['kind']);
            $table->dropColumn(['description', 'poe_budget', 'datasheet_url', 'image']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('is_admin');
        });
    }
};
