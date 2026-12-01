<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('device_models', function (Blueprint $table) {
            $table->id();
            // null: ortak katalog kaydı; dolu: kullanıcının kendi tanımladığı model
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('kind', 20);
            $table->string('vendor', 80);
            $table->string('model', 120);
            // Port grupları: [{ prefix, count, kind, start? }]
            $table->json('ports');
            $table->timestamps();

            $table->index(['vendor', 'model']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_models');
    }
};
