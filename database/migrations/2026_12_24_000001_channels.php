<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A line is a QR-linked WhatsApp number (whatsapp), an official one (whatsapp_cloud) or a mailbox (email).
        Schema::table('devices', function (Blueprint $table) {
            $table->string('channel', 20)->default('whatsapp')->after('id');
            $table->string('external_id', 191)->nullable(); // Meta phone number ID, or the mailbox address
            $table->text('config')->nullable(); // encrypted: tokens, passwords, servers
            $table->text('sync_state')->nullable(); // how far a mailbox has been read
            $table->string('last_error', 500)->nullable();
            $table->unique(['channel', 'external_id']);
        });

        Schema::table('conversations', function (Blueprint $table) {
            $table->string('email', 191)->nullable()->index();
            $table->string('subject')->nullable();
            $table->string('wa_user_id', 191)->nullable(); // WhatsApp's id for people who hide their number
        });

        Schema::table('messages', function (Blueprint $table) {
            $table->longText('email')->nullable(); // from, to, cc, references and earlier text of an email
            $table->index('wa_id');
        });

        Schema::table('requesters', function (Blueprint $table) {
            $table->string('phone', 32)->nullable()->change();
            $table->string('email', 191)->nullable()->unique();
        });
    }

    public function down(): void
    {
        Schema::table('requesters', function (Blueprint $table) {
            $table->dropUnique(['email']);
            $table->dropColumn('email');
        });
        Schema::table('messages', function (Blueprint $table) {
            $table->dropIndex(['wa_id']);
            $table->dropColumn('email');
        });
        Schema::table('conversations', function (Blueprint $table) {
            $table->dropIndex(['email']);
            $table->dropColumn(['email', 'subject', 'wa_user_id']);
        });
        Schema::table('devices', function (Blueprint $table) {
            $table->dropUnique(['channel', 'external_id']);
            $table->dropColumn(['channel', 'external_id', 'config', 'sync_state', 'last_error']);
        });
    }
};
