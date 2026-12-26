<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A linked WhatsApp number (a "line"). Its gateway session id is cc-<id>.
        Schema::create('devices', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('color', 16);
            $table->string('session_id')->nullable()->unique();
            $table->string('phone')->nullable();
            $table->string('wa_name')->nullable();
            $table->string('status')->default('not_linked');
            $table->string('webhook_secret');
            $table->timestamp('linked_at')->nullable();
            $table->timestamps();
        });

        // One chat on one number. The same customer on two numbers is two conversations.
        Schema::create('conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('device_id')->constrained()->cascadeOnDelete();
            $table->string('chat_jid');
            $table->string('title')->nullable();
            $table->string('phone')->nullable();
            $table->boolean('is_group')->default(false);
            $table->string('status')->default('open');
            $table->foreignId('assigned_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('unread_count')->default(0);
            $table->timestamp('last_message_at')->nullable()->index();
            $table->string('last_message_preview')->nullable();
            $table->boolean('last_message_from_me')->default(false);
            $table->timestamps();
            $table->unique(['device_id', 'chat_jid']);
        });

        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained()->cascadeOnDelete();
            $table->string('wa_id')->nullable();
            $table->boolean('from_me')->default(false);
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('sender_name')->nullable();
            $table->string('sender_phone')->nullable();
            $table->string('type')->default('text');
            $table->text('body')->nullable();
            $table->text('quoted_text')->nullable();
            $table->string('media_path')->nullable();
            $table->string('media_mime')->nullable();
            $table->string('media_name')->nullable();
            $table->unsignedBigInteger('media_size')->nullable();
            $table->json('wa_key')->nullable();
            $table->string('status')->default('received');
            $table->string('error')->nullable();
            $table->timestamp('sent_at')->index();
            $table->timestamps();
            $table->unique(['conversation_id', 'wa_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('messages');
        Schema::dropIfExists('conversations');
        Schema::dropIfExists('devices');
    }
};
