<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            // Set by the monitor (lines:check): since when the number has been off, and when IT was told.
            $table->timestamp('offline_since')->nullable();
            $table->timestamp('alerted_at')->nullable();
            $table->timestamp('checked_at')->nullable();
        });

        // Small app settings edited on screen (where alerts go).
        Schema::create('settings', function (Blueprint $table) {
            $table->string('key')->primary();
            $table->text('value')->nullable();
            $table->timestamps();
        });

        // Every alert sent (or that could not be sent), newest first in Settings › Alerts.
        Schema::create('line_alerts', function (Blueprint $table) {
            $table->id();
            $table->string('kind'); // offline, online, gateway_down, gateway_up, test
            $table->text('message');
            $table->string('channel'); // whatsapp, telegram, none
            $table->foreignId('via_device_id')->nullable()->constrained('devices')->nullOnDelete();
            $table->string('error')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('line_alerts');
        Schema::dropIfExists('settings');
        Schema::table('devices', fn (Blueprint $t) => $t->dropColumn(['offline_since', 'alerted_at', 'checked_at']));
    }
};
