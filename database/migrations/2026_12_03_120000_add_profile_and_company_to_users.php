<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Kullanıcı bilgileri (telefon, unvan) ve çıktılarda kullanılan firma bilgileri (ad, adres,
 * iletişim, vergi bilgisi, logo).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('phone', 40)->nullable()->after('email');
            $table->string('title', 120)->nullable()->after('phone');
            $table->string('company_name', 160)->nullable()->after('title');
            $table->string('company_address', 500)->nullable()->after('company_name');
            $table->string('company_phone', 40)->nullable()->after('company_address');
            $table->string('company_email', 160)->nullable()->after('company_phone');
            $table->string('company_website', 255)->nullable()->after('company_email');
            $table->string('company_tax', 160)->nullable()->after('company_website');
            $table->string('company_logo', 300)->nullable()->after('company_tax');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'phone', 'title', 'company_name', 'company_address', 'company_phone',
                'company_email', 'company_website', 'company_tax', 'company_logo',
            ]);
        });
    }
};
