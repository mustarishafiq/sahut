<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Reactions sit on the message they react to: who reacted => emoji. */
    public function up(): void
    {
        Schema::table('messages', function (Blueprint $table) {
            $table->json('reactions')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('messages', function (Blueprint $table) {
            $table->dropColumn('reactions');
        });
    }
};
