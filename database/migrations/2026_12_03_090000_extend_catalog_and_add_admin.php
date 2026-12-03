<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Ürün kataloğu ayrıntıları ve yönetici rolü.
 * - device_models: açıklama, PoE bütçesi, veri sayfası bağlantısı, resim. Port grupları (JSON)
 *   artık hız ve PoE bilgisini de taşır.
 * - users.is_admin: ana listeyi (ortak katalog) yalnızca yöneticiler düzenler. Var olan en eski
 *   kullanıcı yönetici yapılır; böylece kurulumu yapan kişi ana listeyi düzenleyebilir.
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
