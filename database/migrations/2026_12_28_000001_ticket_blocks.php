<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Senders whose messages never open a ticket on their own, on any line. Their messages still come in.
        Schema::create('ticket_blocks', function (Blueprint $table) {
            $table->id();
            $table->string('sender', 191)->unique(); // email address, phone digits, or a group's chat id
            $table->string('name', 190)->nullable();
            $table->foreignId('blocked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ticket_blocks');
    }
};
