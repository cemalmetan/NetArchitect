<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The project document also contains the devices' username / password notes, so it is stored
 * encrypted with APP_KEY in the database. Ciphertext is not valid JSON, so the column type changes.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->longText('data')->change();
        });

        foreach (DB::table('projects')->get(['id', 'data']) as $row) {
            // Same format as the model's "encrypted:array" cast: the encrypted form of the JSON text.
            DB::table('projects')->where('id', $row->id)->update([
                'data' => Crypt::encryptString($row->data),
            ]);
        }
    }

    public function down(): void
    {
        foreach (DB::table('projects')->get(['id', 'data']) as $row) {
            DB::table('projects')->where('id', $row->id)->update([
                'data' => Crypt::decryptString($row->data),
            ]);
        }

        Schema::table('projects', function (Blueprint $table) {
            $table->json('data')->change();
        });
    }
};
