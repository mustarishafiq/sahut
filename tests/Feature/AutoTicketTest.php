<?php

use App\Models\Device;
use App\Models\Ticket;
use App\Models\TicketRule;
use App\Models\User;
use App\Support\TicketKeywords;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(fn () => Http::fake(['*' => Http::response(['status' => 'open'])]));

function autoLine(array $ruleAttrs = [], array $deviceAttrs = []): array
{
    $rule = TicketRule::create([
        'name' => 'Customer requests',
        'enabled' => true,
        'direct_enabled' => true,
        'group_enabled' => true,
        'keywords' => TicketKeywords::defaults(),
        'mention_aliases' => ['it', 'support', 'amir'],
        'default_priority' => 'normal',
        'default_type' => null,
        'auto_detect_type' => true,
        'auto_detect_priority' => true,
        ...$ruleAttrs,
    ]);

    $device = line([
        'phone' => '60123456789',
        'ticket_rule_id' => $rule->id,
        'auto_ticket_enabled' => true,
        ...$deviceAttrs,
    ]);

    return [$device, $rule];
}

test('a personal message matching a keyword opens a ticket silently with auto-detected type and priority', function () {
    [$device, $rule] = autoLine();

    deliver($device, incoming([
        'id' => 'DM1',
        'text' => 'Salam, tolong check tracking number parcel saya',
    ]))->assertOk();

    Http::assertNothingSent();

    $ticket = Ticket::sole();
    expect($ticket->subject)->toBe('Salam, tolong check tracking number parcel saya')
        ->and($ticket->status)->toBe('open')
        ->and($ticket->type)->toBe('delivery')
        ->and($ticket->priority)->toBe('normal')
        ->and($ticket->opened_by)->toBeNull()
        ->and($ticket->ticket_rule_id)->toBe($rule->id)
        ->and($ticket->matched_keyword)->not->toBeNull();
});

test('word-boundary matching avoids false positives like lagi or tisu and ignores non-matching DMs', function () {
    [$device] = autoLine();

    deliver($device, incoming(['id' => 'DM_OK1', 'text' => 'Terima kasih, nanti saya hantar tisu lagi esok']))->assertOk();
    deliver($device, incoming(['id' => 'DM_OK2', 'text' => 'Ok semua dah disusun kemas']))->assertOk();

    expect(Ticket::count())->toBe(0);
});

test('a group message requires both a mention and a keyword', function () {
    [$device] = autoLine();

    $groupBase = [
        'chatId' => '120363012345678901@g.us',
        'chatName' => 'Kedai Operations',
        'isGroup' => true,
        'from' => '60112223344',
        'name' => 'Farah',
    ];

    // Keyword without mention -> no ticket.
    deliver($device, incoming([...$groupBase, 'id' => 'G1', 'text' => 'Tolong check parcel sekarang']))->assertOk();
    expect(Ticket::count())->toBe(0);

    // Email address containing @it -> not a mention.
    deliver($device, incoming([...$groupBase, 'id' => 'G2', 'text' => 'Email ke help@it.com untuk refund']))->assertOk();
    expect(Ticket::count())->toBe(0);

    // Mention without keyword -> no ticket.
    deliver($device, incoming([...$groupBase, 'id' => 'G3', 'text' => '@amir jom makan tengah hari']))->assertOk();
    expect(Ticket::count())->toBe(0);

    // Alias mention + keyword -> opens ticket with @alias stripped from subject.
    deliver($device, incoming([...$groupBase, 'id' => 'G4', 'text' => '@amir urgent parcel pecah semua']))->assertOk();

    $ticket = Ticket::sole();
    expect($ticket->subject)->toBe('urgent parcel pecah semua')
        ->and($ticket->type)->toBe('complaint')
        ->and($ticket->priority)->toBe('urgent');
});

test('group mentions work via @phone text and gateway mentions payload', function () {
    [$device] = autoLine(['mention_aliases' => []]);

    // Via @<device.phone> in text.
    deliver($device, incoming([
        'id' => 'GP1',
        'chatId' => '120363000000000001@g.us',
        'chatName' => 'Group A',
        'isGroup' => true,
        'text' => '@60123456789 dah bayar tapi tak dapat resit, penting',
    ]))->assertOk();

    $t1 = Ticket::latest('id')->first();
    expect($t1->subject)->toBe('dah bayar tapi tak dapat resit, penting')
        ->and($t1->type)->toBe('payment')
        ->and($t1->priority)->toBe('high');

    // Via gateway mentions JID array.
    deliver($device, incoming([
        'id' => 'GP2',
        'chatId' => '120363000000000002@g.us',
        'chatName' => 'Group B',
        'isGroup' => true,
        'text' => 'Nak order 20 lagi, urgent',
        'mentions' => ['60123456789@s.whatsapp.net'],
    ]))->assertOk();

    $t2 = Ticket::latest('id')->first();
    expect($t2->id)->not->toBe($t1->id)
        ->and($t2->type)->toBe('order')
        ->and($t2->priority)->toBe('urgent');
});

test('duplicate unresolved tickets are never created and outgoing messages are ignored', function () {
    [$device] = autoLine();

    // Outgoing message with keyword -> ignored.
    deliver($device, incoming(['id' => 'OUT1', 'fromMe' => true, 'text' => 'Saya tengah check masalah ni']))->assertOk();
    expect(Ticket::count())->toBe(0);

    // First incoming keyword -> creates ticket.
    deliver($device, incoming(['id' => 'IN1', 'text' => 'Tolong, barang rosak']))->assertOk();
    expect(Ticket::count())->toBe(1);

    // Second incoming keyword while ticket is still open -> no duplicate.
    deliver($device, incoming(['id' => 'IN2', 'text' => 'Urgent, masalah lagi']))->assertOk();
    expect(Ticket::count())->toBe(1);
});

test('multi-configuration rules and per-line on/off switches work independently', function () {
    $itRule = TicketRule::create([
        'name' => 'IT',
        'enabled' => true,
        'direct_enabled' => true,
        'group_enabled' => true,
        'keywords' => ['error', 'rosak'],
        'mention_aliases' => ['it'],
        'default_priority' => 'normal',
        'default_type' => 'delivery',
        'auto_detect_type' => false,
        'auto_detect_priority' => false,
    ]);

    $salesRule = TicketRule::create([
        'name' => 'Sales Escalation',
        'enabled' => true,
        'direct_enabled' => true,
        'group_enabled' => false,
        'keywords' => ['refund', 'complaint'],
        'mention_aliases' => [],
        'default_priority' => 'high',
        'default_type' => 'other',
        'auto_detect_type' => false,
        'auto_detect_priority' => false,
    ]);

    $itLineOn = line(['name' => 'IT On', 'ticket_rule_id' => $itRule->id, 'auto_ticket_enabled' => true]);
    $itLineOff = line(['name' => 'IT Off', 'ticket_rule_id' => $itRule->id, 'auto_ticket_enabled' => false]);
    $salesLine = line(['name' => 'Sales', 'ticket_rule_id' => $salesRule->id, 'auto_ticket_enabled' => true]);

    // Line with auto_ticket_enabled = false does not create a ticket.
    deliver($itLineOff, incoming(['id' => 'M1', 'text' => 'Ada error']))->assertOk();
    expect(Ticket::count())->toBe(0);

    // Line with auto_ticket_enabled = true on the same rule creates one.
    deliver($itLineOn, incoming(['id' => 'M2', 'text' => 'Ada error']))->assertOk();
    expect(Ticket::count())->toBe(1)
        ->and(Ticket::first()->type)->toBe('delivery')
        ->and(Ticket::first()->priority)->toBe('normal');

    // Sales line uses its own keywords & defaults.
    deliver($salesLine, incoming(['id' => 'M3', 'text' => 'Ada error']))->assertOk();
    expect(Ticket::count())->toBe(1);

    deliver($salesLine, incoming(['id' => 'M4', 'text' => 'Customer minta refund']))->assertOk();
    expect(Ticket::count())->toBe(2)
        ->and(Ticket::latest('id')->first()->priority)->toBe('high')
        ->and(Ticket::latest('id')->first()->type)->toBe('other');

    // Turning off the rule pauses all lines on it.
    $itRule->update(['enabled' => false]);
    deliver($itLineOn, incoming(['id' => 'M5', 'chatId' => '60199999999@s.whatsapp.net', 'from' => '60199999999', 'text' => 'Rosak lagi']))->assertOk();
    expect(Ticket::count())->toBe(2);
});

test('staff can manage auto-ticket rules, link lines, toggle per line, and test sample messages', function () {
    $me = User::factory()->create();
    $device = line(['name' => 'Personal', 'phone' => '60123456789']);

    // Default seeded rule exists from migration.
    $this->actingAs($me)->get('/settings/auto-tickets')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/auto-tickets')
            ->has('rules', 1)
            ->where('rules.0.name', 'Customer requests'));

    // Create a second rule linked to the device.
    $this->actingAs($me)->post('/settings/auto-tickets', [
        'name' => 'Personal support',
        'enabled' => true,
        'direct_enabled' => true,
        'group_enabled' => true,
        'keywords' => ['isu', 'tolong', 'error'],
        'mention_aliases' => ['@bos', 'amir'],
        'default_priority' => 'normal',
        'default_type' => null,
        'auto_detect_type' => true,
        'auto_detect_priority' => true,
        'device_ids' => [$device->id],
    ])->assertRedirect()->assertSessionHasNoErrors();

    $rule = TicketRule::where('name', 'Personal support')->sole();
    expect($rule->mention_aliases)->toBe(['bos', 'amir'])
        ->and($device->fresh()->ticket_rule_id)->toBe($rule->id)
        ->and($device->fresh()->auto_ticket_enabled)->toBeTrue();

    // Toggle off directly on the line.
    $this->actingAs($me)->patch("/lines/{$device->id}/auto-ticket", [
        'auto_ticket_enabled' => false,
    ])->assertRedirect();
    expect($device->fresh()->auto_ticket_enabled)->toBeFalse()
        ->and($device->fresh()->ticket_rule_id)->toBe($rule->id);

    // Test endpoint simulates a group message without creating a ticket.
    $this->actingAs($me)->postJson("/settings/auto-tickets/{$rule->id}/test", [
        'text' => '@amir tolong tracking parcel urgent',
        'is_group' => true,
    ])->assertOk()->assertJson([
        'matched' => true,
        'keyword' => 'tolong',
        'type' => 'delivery',
        'priority' => 'urgent',
    ]);
    expect(Ticket::count())->toBe(0);

    // Deleting the rule cleanly detaches the device and turns auto_ticket_enabled off.
    $this->actingAs($me)->delete("/settings/auto-tickets/{$rule->id}")->assertRedirect();
    expect(TicketRule::find($rule->id))->toBeNull()
        ->and($device->fresh()->ticket_rule_id)->toBeNull()
        ->and($device->fresh()->auto_ticket_enabled)->toBeFalse();
});
