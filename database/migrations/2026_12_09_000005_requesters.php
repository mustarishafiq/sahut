<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The people who ask for help, known by their phone number across every line.
        Schema::create('requesters', function (Blueprint $table) {
            $table->id();
            $table->string('phone', 32)->unique(); // digits only, as in conversations.phone
            $table->string('name', 120)->nullable();
            $table->string('department', 120)->nullable();
            $table->string('role', 120)->nullable();
            $table->string('location', 120)->nullable();
            $table->text('note')->nullable(); // stays with the person, not one chat
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('requesters');
    }
};
