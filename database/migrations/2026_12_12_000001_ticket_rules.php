<?php

use App\Support\TicketKeywords;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ticket_rules', function (Blueprint $table) {
            $table->id();
            $table->string('name', 60);
            $table->boolean('enabled')->default(true);
            $table->boolean('direct_enabled')->default(true);
            $table->boolean('group_enabled')->default(true);
            $table->json('keywords');
            $table->json('mention_aliases')->nullable();
            $table->string('default_priority', 16)->default('normal');
            $table->string('default_type', 24)->nullable();
            $table->boolean('auto_detect_type')->default(true);
            $table->boolean('auto_detect_priority')->default(true);
            $table->timestamps();
        });

        Schema::table('devices', function (Blueprint $table) {
            $table->foreignId('ticket_rule_id')->nullable()->after('status')->constrained('ticket_rules')->nullOnDelete();
            $table->boolean('auto_ticket_enabled')->default(false)->after('ticket_rule_id');
        });

        Schema::table('tickets', function (Blueprint $table) {
            $table->foreignId('ticket_rule_id')->nullable()->after('opened_by')->constrained('ticket_rules')->nullOnDelete();
            $table->string('matched_keyword', 60)->nullable()->after('ticket_rule_id');
        });

        // Seed one ready-to-use default configuration; existing lines stay off until linked and turned on.
        $now = now();
        DB::table('ticket_rules')->insert([
            'name' => 'IT helpdesk',
            'enabled' => true,
            'direct_enabled' => true,
            'group_enabled' => true,
            'keywords' => json_encode(TicketKeywords::defaults()),
            'mention_aliases' => json_encode(['it', 'support', 'helpdesk']),
            'default_priority' => 'normal',
            'default_type' => null,
            'auto_detect_type' => true,
            'auto_detect_priority' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }

    public function down(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->dropConstrainedForeignId('ticket_rule_id');
            $table->dropColumn('matched_keyword');
        });

        Schema::table('devices', function (Blueprint $table) {
            $table->dropConstrainedForeignId('ticket_rule_id');
            $table->dropColumn('auto_ticket_enabled');
        });

        Schema::dropIfExists('ticket_rules');
    }
};
