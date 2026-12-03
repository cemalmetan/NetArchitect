<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Markalar: katalogdaki ürünlerin üreticileri; logo ve web adresiyle. Ürünler markaya adıyla
 * (device_models.vendor) bağlanır. Ana listedeki mevcut markalar baştan eklenir.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('brands', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80)->unique();
            $table->string('logo', 300)->nullable();
            $table->string('website', 300)->nullable();
            $table->timestamps();
        });

        $now = now();
        $vendors = DB::table('device_models')->whereNull('user_id')->where('vendor', '!=', 'Generic')
            ->distinct()->orderBy('vendor')->pluck('vendor');
        foreach ($vendors as $vendor) {
            DB::table('brands')->insertOrIgnore(['name' => $vendor, 'created_at' => $now, 'updated_at' => $now]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('brands');
    }
};
