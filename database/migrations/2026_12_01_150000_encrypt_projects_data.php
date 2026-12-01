<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Proje belgesi cihazların kullanıcı adı / şifre notlarını da içerdiği için veritabanında
 * APP_KEY ile şifreli saklanır. Şifreli metin geçerli JSON olmadığından kolon türü değişir.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->longText('data')->change();
        });

        foreach (DB::table('projects')->get(['id', 'data']) as $row) {
            // Modelin "encrypted:array" dönüşümüyle aynı biçim: JSON metninin şifrelenmiş hâli.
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
