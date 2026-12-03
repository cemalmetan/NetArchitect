<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Brands: the manufacturers of catalog products, with logo and website. Products are linked to a
 * brand by name (device_models.vendor). Existing brands in the main list are added up front.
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
