<?php

use App\Models\Conversation;
use App\Models\Requester;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(fn () => Http::fake(['*' => Http::response(['status' => 'open'])]));

test('requester details are kept by phone number and follow the person to every line', function () {
    $me = User::factory()->create(['name' => 'Aziz']);
    $helpdesk = line(['name' => 'Helpdesk']);
    $sales = line(['name' => 'Sales', 'color' => 'cobalt']);
    $a = Conversation::create(['device_id' => $helpdesk->id, 'chat_jid' => '60112223344@s.whatsapp.net', 'title' => 'Farah', 'phone' => '60112223344', 'status' => 'open']);
    $b = Conversation::create(['device_id' => $sales->id, 'chat_jid' => '60112223344@s.whatsapp.net', 'title' => 'Farah A.', 'phone' => '60112223344', 'status' => 'done', 'last_message_at' => now()]);
    $b->tickets()->create(['subject' => 'Printer offline', 'priority' => 'normal', 'type' => 'printer']);

    $this->actingAs($me)->put("/conversations/{$a->id}/requester", [
        'name' => ' Farah Aziz ', 'department' => 'Finance', 'role' => '', 'location' => 'HQ', 'note' => 'Uses a Mac.',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $saved = Requester::sole();
    expect($saved->phone)->toBe('60112223344')
        ->and($saved->name)->toBe('Farah Aziz')
        ->and($saved->role)->toBeNull();

    $this->actingAs($me)->get("/inbox/{$a->id}")
        ->assertInertia(fn (Assert $page) => $page
            ->where('active.requester.profile.department', 'Finance')
            ->where('active.requester.profile.updated_by', 'Aziz')
            ->where('active.requester.ticket_count', 1)
            ->where('active.requester.tickets.0.subject', 'Printer offline')
            ->where('active.requester.tickets.0.conversation_id', $b->id)
            ->has('active.requester.chats', 1)
            ->where('active.requester.chats.0.id', $b->id));

    // The same person on the other line sees the same details, and saving again updates them.
    $this->actingAs($me)->put("/conversations/{$b->id}/requester", ['name' => 'Farah Aziz', 'department' => 'Finance', 'role' => 'Executive']);
    expect(Requester::count())->toBe(1)->and(Requester::first()->role)->toBe('Executive');
});

test('group chats have no requester', function () {
    $me = User::factory()->create();
    $group = Conversation::create(['device_id' => line()->id, 'chat_jid' => '120363012345678901@g.us', 'title' => 'IT team', 'is_group' => true, 'status' => 'open']);

    $this->actingAs($me)->get("/inbox/{$group->id}")
        ->assertInertia(fn (Assert $page) => $page->where('active.requester', null));
    $this->actingAs($me)->put("/conversations/{$group->id}/requester", ['name' => 'x'])->assertStatus(422);
});
