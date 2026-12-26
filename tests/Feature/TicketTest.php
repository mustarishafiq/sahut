<?php

use App\Models\Conversation;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(fn () => Http::fake(['*' => Http::response(['status' => 'open'])]));

function requester(): Conversation
{
    $device = line();

    return Conversation::create([
        'device_id' => $device->id, 'chat_jid' => '60112223344@s.whatsapp.net', 'title' => 'Farah', 'phone' => '60112223344',
        'status' => 'done', 'last_message_at' => now(),
    ]);
}

test('a ticket opened from a chat reopens the chat, tells no one, and shows in the Inbox', function () {
    $me = User::factory()->create();
    $chat = requester();

    $this->actingAs($me)->post("/conversations/{$chat->id}/tickets", ['subject' => ' Laptop will not start ', 'priority' => 'high', 'type' => 'hardware'])
        ->assertRedirect()->assertSessionHasNoErrors();

    Http::assertNothingSent();
    $ticket = Ticket::first();
    expect($ticket->subject)->toBe('Laptop will not start')
        ->and($ticket->opened_by)->toBe($me->id)
        ->and($chat->fresh()->status)->toBe('open');

    $this->actingAs($me)->get("/inbox/{$chat->id}")
        ->assertInertia(fn (Assert $page) => $page
            ->where('conversations.0.ticket.id', $ticket->id)
            ->where('conversations.0.ticket.priority', 'high')
            ->where('active.ticket.subject', 'Laptop will not start')
            ->where('active.ticket.type', 'hardware')
            ->where('ticketTypes.hardware', 'Hardware'));

    // One ticket in hand per chat.
    $this->actingAs($me)->post("/conversations/{$chat->id}/tickets", ['subject' => 'Another', 'priority' => 'normal'])
        ->assertSessionHasErrors('subject');
    expect(Ticket::count())->toBe(1);
});

test('a waiting ticket is back to open when the requester replies, and the first staff reply is its first response', function () {
    $chat = requester();
    $ticket = $chat->tickets()->create(['subject' => 'Printer jam', 'priority' => 'normal', 'status' => 'waiting']);

    deliver($chat->device, incoming(['fromMe' => true, 'id' => 'OUT1', 'text' => 'Did that work?']))->assertOk();
    expect($ticket->fresh()->first_response_at)->not->toBeNull()
        ->and($ticket->fresh()->status)->toBe('waiting');

    deliver($chat->device, incoming(['id' => 'IN1', 'text' => 'Still jammed']))->assertOk();
    expect($ticket->fresh()->status)->toBe('open');
});

test('resolving a ticket marks the chat done, marking the chat done resolves the ticket, and a ticket can be reopened', function () {
    $me = User::factory()->create();
    $chat = requester();
    $ticket = $chat->tickets()->create(['subject' => 'VPN drops', 'priority' => 'urgent']);
    $chat->update(['status' => 'open']);

    $this->actingAs($me)->patch("/tickets/{$ticket->id}", ['status' => 'resolved'])->assertRedirect();
    expect($ticket->fresh()->status)->toBe('resolved')
        ->and($ticket->fresh()->resolved_by)->toBe($me->id)
        ->and($chat->fresh()->status)->toBe('done');

    $this->actingAs($me)->patch("/tickets/{$ticket->id}", ['status' => 'open'])->assertRedirect();
    expect($ticket->fresh()->status)->toBe('open')
        ->and($ticket->fresh()->resolved_at)->toBeNull()
        ->and($chat->fresh()->status)->toBe('open');

    $this->actingAs($me)->patch("/conversations/{$chat->id}", ['status' => 'done']);
    expect($ticket->fresh()->status)->toBe('resolved');
});

test('the Tickets page lists tickets in hand, most urgent first, and filters them', function () {
    $me = User::factory()->create();
    $chat = requester();
    $low = $chat->tickets()->create(['subject' => 'Mouse', 'priority' => 'low', 'type' => 'hardware']);
    $low->update(['status' => 'resolved']);
    $chat->tickets()->create(['subject' => 'Email password', 'priority' => 'normal', 'type' => 'access']);
    $other = Conversation::create(['device_id' => $chat->device_id, 'chat_jid' => '60119998888@s.whatsapp.net', 'title' => 'Kumar', 'status' => 'open']);
    $other->tickets()->create(['subject' => 'Server down', 'priority' => 'urgent', 'type' => 'network']);

    $this->actingAs($me)->get('/tickets')
        ->assertInertia(fn (Assert $page) => $page->component('tickets')
            ->has('tickets.data', 2)
            ->where('tickets.data.0.subject', 'Server down')
            ->where('tickets.data.0.conversation.name', 'Kumar')
            ->where('counts.open', 2)
            ->where('counts.urgent', 1));

    $this->actingAs($me)->get('/tickets?view=resolved')
        ->assertInertia(fn (Assert $page) => $page->has('tickets.data', 1)->where('tickets.data.0.subject', 'Mouse'));

    $this->actingAs($me)->get('/tickets?view=all&type=access')
        ->assertInertia(fn (Assert $page) => $page->has('tickets.data', 1)->where('tickets.data.0.subject', 'Email password'));

    $this->actingAs($me)->get('/tickets?q=kumar')
        ->assertInertia(fn (Assert $page) => $page->has('tickets.data', 1));
});

test('picking a ticket on the Tickets page brings its chat, notes and requester, and sends nothing', function () {
    $me = User::factory()->create(['name' => 'Nur Aisyah']);
    $chat = requester();
    $ticket = $chat->tickets()->create(['subject' => 'Printer jam', 'priority' => 'high', 'opened_by' => $me->id]);
    $chat->messages()->create(['from_me' => false, 'type' => 'text', 'body' => 'Printer stuck again', 'status' => 'received', 'sent_at' => now()]);
    $chat->notes()->create(['user_id' => $me->id, 'body' => 'Try the toner first.']);

    $this->actingAs($me)->get('/tickets')
        ->assertInertia(fn (Assert $page) => $page->component('tickets')->where('selected', null));

    $this->actingAs($me)->get("/tickets?ticket={$ticket->id}")
        ->assertInertia(fn (Assert $page) => $page
            ->where('selected.ticket.id', $ticket->id)
            ->where('selected.ticket.opened_by', 'Nur Aisyah')
            ->where('selected.conversation.id', $chat->id)
            ->where('selected.messages.0.body', 'Printer stuck again')
            ->where('selected.notes.0.body', 'Try the toner first.')
            ->where('selected.requester.phone', '60112223344')
            ->has('users', 1));

    Http::assertNothingSent();
});
