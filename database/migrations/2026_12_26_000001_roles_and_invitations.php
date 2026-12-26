<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role', 16)->default('agent');
        });

        // On an existing database, someone must be able to manage it: the oldest account.
        if ($first = DB::table('users')->min('id')) {
            DB::table('users')->where('id', $first)->update(['role' => 'owner']);
        }

        Schema::create('invitations', function (Blueprint $table) {
            $table->id();
            $table->string('email')->unique();
            $table->string('role', 16);
            $table->string('token_hash', 64)->unique(); // The link itself is shown once and never stored.
            $table->foreignId('invited_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('expires_at');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invitations');
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('role');
        });
    }
};
