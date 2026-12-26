<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Where a reply was written: app (Inbox), api (a staff member's API token) or ai (the AI gateway).
        Schema::table('messages', function (Blueprint $table) {
            $table->string('via')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('messages', fn (Blueprint $t) => $t->dropColumn('via'));
    }
};
