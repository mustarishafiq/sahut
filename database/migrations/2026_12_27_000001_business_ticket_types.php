<?php

use App\Support\TicketKeywords;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * From an IT helpdesk to a business that sells things: ticket types, the ready-made
 * auto-ticket rule, and what is kept about a customer.
 */
return new class extends Migration
{
    private const OLD_TYPES = ['hardware', 'software', 'network', 'access', 'printer'];

    public function up(): void
    {
        DB::table('tickets')->whereIn('type', self::OLD_TYPES)->update(['type' => 'other']);
        DB::table('ticket_rules')->whereIn('default_type', self::OLD_TYPES)->update(['default_type' => null]);

        // The ready-made rule, if it was never edited and never used, becomes one for customers.
        DB::table('ticket_rules')->where('name', 'IT helpdesk')->whereColumn('created_at', 'updated_at')
            ->whereNotIn('id', DB::table('tickets')->whereNotNull('ticket_rule_id')->select('ticket_rule_id'))
            ->update([
                'name' => 'Customer requests',
                'keywords' => json_encode(TicketKeywords::defaults()),
                'mention_aliases' => json_encode(['admin', 'support']),
            ]);

        Schema::table('requesters', function (Blueprint $table) {
            $table->renameColumn('department', 'company');
        });
        Schema::table('requesters', function (Blueprint $table) {
            $table->renameColumn('location', 'address');
        });
        // A job title is not asked for any more; what was written is kept in the note.
        DB::table('requesters')->whereNotNull('role')->orderBy('id')->each(function (object $r) {
            DB::table('requesters')->where('id', $r->id)->update(['note' => trim($r->role."\n".$r->note)]);
        });
        Schema::table('requesters', function (Blueprint $table) {
            $table->dropColumn('role');
        });
        Schema::table('requesters', function (Blueprint $table) {
            $table->string('address', 300)->nullable()->change();
        });
    }

    public function down(): void
    {
        DB::table('tickets')->whereIn('type', ['order', 'delivery', 'payment', 'complaint'])->update(['type' => 'other']);
        DB::table('ticket_rules')->whereIn('default_type', ['order', 'delivery', 'payment', 'complaint'])->update(['default_type' => null]);

        Schema::table('requesters', function (Blueprint $table) {
            $table->string('role', 120)->nullable();
            $table->renameColumn('company', 'department');
        });
        Schema::table('requesters', function (Blueprint $table) {
            $table->renameColumn('address', 'location');
        });
    }
};
