<?php

use App\Models\Conversation;
use App\Models\Device;
use App\Models\User;
use App\Services\Reports;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(fn () => Http::fake(['*' => Http::response(['status' => 'open'])]));

function said(Conversation $chat, string $at, bool $fromMe, ?int $userId = null): void
{
    static $n = 0;
    $chat->messages()->create([
        'wa_id' => 'R'.++$n, 'from_me' => $fromMe, 'user_id' => $userId, 'type' => 'text', 'body' => 'x',
        'status' => $fromMe ? 'sent' : 'received', 'sent_at' => CarbonImmutable::parse($at, 'Asia/Kuala_Lumpur')->utc(),
    ]);
}

function chatOn(Device $device, string $jid, bool $group = false): Conversation
{
    return Conversation::create(['device_id' => $device->id, 'chat_jid' => $jid, 'title' => $jid, 'is_group' => $group, 'status' => 'open']);
}

test('first reply time counts each customer turn once, from its first message to the team\'s next one', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-09 17:00', 'Asia/Kuala_Lumpur'));
    $aziz = User::factory()->create(['name' => 'Aziz']);
    $line = line();
    $a = chatOn($line, '60111@s.whatsapp.net');
    $b = chatOn($line, '60112@s.whatsapp.net');
    $group = chatOn($line, '1203@g.us', true);

    // A: two messages, answered 10 min after the first; then a new turn answered in 30.
    said($a, '2026-12-09 09:00', false);
    said($a, '2026-12-09 09:05', false);
    said($a, '2026-12-09 09:10', true, $aziz->id);
    said($a, '2026-12-09 10:00', false);
    said($a, '2026-12-09 10:30', true, $aziz->id);
    // B: still waiting.
    said($b, '2026-12-09 11:00', false);
    // Groups are left out.
    said($group, '2026-12-09 12:00', false);

    $s = Reports::for('today')->summary();

    expect($s['received'])->toBe(5)
        ->and($s['sent'])->toBe(2)
        ->and($s['first_reply'])->toBe(20.0)
        ->and($s['within_target'])->toBe(33)   // 1 of 3 turns within 15 min
        ->and($s['waiting'])->toBe(1);

    $team = Reports::for('today')->team();
    expect($team->firstWhere('name', 'Aziz'))->toMatchArray(['replies' => 2, 'first_reply' => 20.0]);
});

test('Reports compares a period with the one before it and can show one line', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-09 17:00', 'Asia/Kuala_Lumpur'));
    $me = User::factory()->create();
    $one = line(['name' => 'Helpdesk']);
    $two = line(['name' => 'Sales', 'color' => 'cobalt']);
    said(chatOn($one, '60121@s.whatsapp.net'), '2026-12-08 10:00', false);
    said(chatOn($one, '60122@s.whatsapp.net'), '2026-12-09 10:00', false);
    said(chatOn($two, '60123@s.whatsapp.net'), '2026-12-09 11:00', false);
    $ticket = chatOn($one, '60124@s.whatsapp.net')->tickets()->create(['subject' => 'Late parcel', 'priority' => 'high', 'type' => 'delivery']);
    $ticket->resolve($me->id);

    $this->actingAs($me)->get('/reports?period=today')
        ->assertInertia(fn (Assert $page) => $page->component('reports')
            ->where('summary.received', 2)
            ->where('before.received', 1)
            ->where('summary.tickets_resolved', 1)
            ->where('tickets.by_type.0.type', 'delivery')
            ->where('tickets.by_priority.high', 1)
            ->where('team.0.resolved', 1)
            ->has('lines', 2));

    $this->actingAs($me)->get("/reports?period=today&line={$two->id}")
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.line', $two->id)
            ->where('summary.received', 1)
            ->where('summary.tickets_resolved', 0)
            ->has('lines', 1));
});

test('days start at midnight in the report time zone', function () {
    $report = Reports::for('7d', null, CarbonImmutable::parse('2026-12-09 01:00', 'Asia/Kuala_Lumpur'));

    expect($report->from->toDateTimeString())->toBe('2026-12-02 16:00:00')  // 3 Dec 00:00 in Malaysia
        ->and($report->previous()->from->toDateTimeString())->toBe('2026-11-26 15:00:00');  // the same 6 days and 1 hour, just before
});

test('the timeline steps by hour for today and by day otherwise, with messages by hour of day', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-09 17:30', 'Asia/Kuala_Lumpur'));
    $device = line();
    $chat = chatOn($device, '60113@s.whatsapp.net');

    said(chatOn($device, '60114@s.whatsapp.net'), '2026-12-08 09:00', false);
    said($chat, '2026-12-09 09:00', false);
    said($chat, '2026-12-09 09:20', false);
    said($chat, '2026-12-09 09:30', true);
    said($chat, '2026-12-09 14:00', false);

    $today = Reports::for('today');
    $steps = collect($today->timeline());

    expect($steps)->toHaveCount(18)   // 00:00 to 17:00
        ->and($steps[9])->toMatchArray(['received' => 2, 'sent' => 1, 'first_reply' => 30.0])
        ->and($steps[14])->toMatchArray(['received' => 1, 'sent' => 0, 'first_reply' => null])
        ->and($today->hours()[9])->toBe(2);

    $week = collect(Reports::for('7d')->timeline());

    expect($week)->toHaveCount(7)
        ->and($week[5]['received'])->toBe(1)   // 8 Dec
        ->and($week[6]['received'])->toBe(3)   // 9 Dec
        ->and(Reports::for('7d')->hours()[9])->toBe(3);
});
