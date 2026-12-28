<?php

use App\Models\Conversation;
use App\Models\Ticket;
use App\Models\TicketBlock;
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

    $this->actingAs($me)->post("/conversations/{$chat->id}/tickets", ['subject' => ' Laptop will not start ', 'priority' => 'high', 'type' => 'complaint'])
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
            ->where('active.ticket.type', 'complaint')
            ->where('ticketTypes.delivery', 'Delivery'));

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

test('the board puts tickets in columns by status, most urgent first, and filters them', function () {
    $me = User::factory()->create();
    $chat = requester();
    $chat->tickets()->create(['subject' => 'Old receipt', 'priority' => 'low', 'type' => 'payment'])->resolve($me->id);
    $chat->tickets()->create(['subject' => 'Change of address', 'priority' => 'normal', 'type' => 'delivery']);
    $other = Conversation::create(['device_id' => $chat->device_id, 'chat_jid' => '60119998888@s.whatsapp.net', 'title' => 'Kumar', 'status' => 'open', 'assigned_user_id' => $me->id]);
    $other->tickets()->create(['subject' => 'Parcel lost', 'priority' => 'urgent', 'type' => 'complaint']);
    $this->travel(8)->days();
    $chat->tickets()->create(['subject' => 'Waiting for photo', 'priority' => 'normal', 'type' => 'complaint', 'status' => 'waiting']);

    $this->actingAs($me)->get('/tickets')
        ->assertInertia(fn (Assert $page) => $page->component('tickets')
            ->has('columns.open', 2)
            ->where('columns.open.0.subject', 'Parcel lost')
            ->where('columns.open.0.conversation.name', 'Kumar')
            ->has('columns.waiting', 1)
            ->has('columns.resolved', 0) // Resolved more than a week ago.
            ->where('counts.open', 2)
            ->where('mineCount', 1));

    $this->actingAs($me)->get('/tickets?type=complaint')
        ->assertInertia(fn (Assert $page) => $page->has('columns.open', 1)->has('columns.waiting', 1));
    $this->actingAs($me)->get('/tickets?mine=1')
        ->assertInertia(fn (Assert $page) => $page->has('columns.open', 1)->has('columns.waiting', 0));
    $this->actingAs($me)->get('/tickets?q=kumar')
        ->assertInertia(fn (Assert $page) => $page->has('columns.open', 1)->has('columns.waiting', 0));
    // A search looks through all resolved tickets.
    $this->actingAs($me)->get('/tickets?q=receipt')
        ->assertInertia(fn (Assert $page) => $page->has('columns.resolved', 1));
});

test('an old link to a ticket opens its chat', function () {
    $chat = requester();
    $ticket = $chat->tickets()->create(['subject' => 'Late parcel', 'priority' => 'high']);

    $this->actingAs(User::factory()->create())->get("/tickets?ticket={$ticket->id}")->assertRedirect("/inbox/{$chat->id}");
    $this->get('/tickets?ticket=999')->assertRedirect('/tickets');
});

test('anyone on the team can delete a ticket, the chat stays, and only owners and admins can block', function () {
    $chat = requester();
    $other = $chat->tickets()->create(['subject' => 'Old', 'priority' => 'normal', 'status' => 'resolved']);
    $ticket = $chat->tickets()->create(['subject' => 'Not a request', 'priority' => 'normal']);

    $this->delete("/tickets/{$ticket->id}")->assertRedirect(route('login'));

    $this->actingAs(User::factory()->agent()->create());
    $this->delete("/tickets/{$ticket->id}", ['block' => true])->assertForbidden();
    $this->delete("/tickets/{$ticket->id}", ['siblings' => true])->assertForbidden();
    expect(Ticket::count())->toBe(2)->and(TicketBlock::count())->toBe(0);

    $this->delete("/tickets/{$ticket->id}")->assertRedirect();
    Http::assertNothingSent();
    expect(Ticket::pluck('id')->all())->toBe([$other->id])->and($chat->fresh())->not->toBeNull();
});
