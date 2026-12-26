<?php

use App\Models\Conversation;
use App\Models\Requester;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

/** A chat with messages given as [minutes ago, from us?]. */
function chatWith(string $name, string $phone, array $messages, array $attrs = []): Conversation
{
    $line = $attrs['device_id'] ?? line()->id;
    $last = end($messages);
    $chat = Conversation::create([
        'device_id' => $line, 'chat_jid' => "{$phone}@s.whatsapp.net", 'title' => $name, 'phone' => $phone, 'status' => 'open',
        'last_message_at' => now()->subMinutes($last[0]), 'last_message_from_me' => $last[1], ...$attrs,
    ]);
    foreach ($messages as [$ago, $mine]) {
        $chat->messages()->create(['from_me' => $mine, 'type' => 'text', 'body' => 'x', 'status' => $mine ? 'sent' : 'received', 'sent_at' => now()->subMinutes($ago)]);
    }

    return $chat;
}

test('Today lists who waits for an answer, longest first, counted from their first unanswered message', function () {
    $this->freezeSecond();
    $me = User::factory()->create();
    chatWith('Short', '60110000001', [[10, false]], ['assigned_user_id' => $me->id]);
    chatWith('Long', '60110000002', [[300, false], [200, true], [90, false], [5, false]]);
    chatWith('Answered', '60110000003', [[60, false], [50, true]]);
    chatWith('Done', '60110000004', [[500, false]], ['status' => 'done']);
    chatWith('Group', '60110000005', [[500, false]], ['is_group' => true]);

    $this->actingAs($me)->get('/')->assertOk()->assertInertia(fn (Assert $page) => $page->component('today')
        ->has('waiting', 2)
        ->where('waiting.0.name', 'Long')
        ->where('waiting.0.since', now()->subMinutes(90)->toImmutable()->toIso8601String())
        ->where('waiting.1.name', 'Short')
        ->where('counts', ['waiting' => 2, 'mine' => 1, 'unassigned' => 1])
        ->where('team.0.waiting', 1));
});

test('Today shows a person their own tickets and the notes that mention them until they open the chat', function () {
    $me = User::factory()->create(['name' => 'Aina Zulkifli']);
    $chat = chatWith('Kumar', '60110000001', [[10, false]], ['assigned_user_id' => $me->id]);
    $chat->tickets()->create(['subject' => 'Late parcel', 'priority' => 'high']);
    $this->actingAs(User::factory()->create())->post("/conversations/{$chat->id}/notes", ['body' => '@Aina Zulkifli please call']);

    $this->actingAs($me)->get('/')->assertInertia(fn (Assert $page) => $page
        ->where('tickets.total', 1)->where('tickets.items.0.name', 'Kumar')
        ->has('mentions', 1)->where('mentions.0.conversation_id', $chat->id));

    $this->get("/inbox/{$chat->id}");
    $this->get('/')->assertInertia(fn (Assert $page) => $page->has('mentions', 0));
});

test('a customer is one entry however many lines they wrote to, and can be found by what the team knows', function () {
    $me = User::factory()->create();
    $a = chatWith('Farah', '60112223344', [[60, false]]);
    $b = chatWith('Farah A', '60112223344', [[5, false]], ['status' => 'done']);
    chatWith('Kumar', '60119998888', [[30, false]], ['status' => 'done']);
    chatWith('Team group', '60117777777', [[1, false]], ['is_group' => true, 'phone' => null]);
    Conversation::whereKey($a->id)->update(['created_at' => now()->subDays(30)]);
    Requester::create(['phone' => '60112223344', 'name' => 'Farah Aziz', 'company' => 'Kedai Maju']);

    $this->actingAs($me)->get('/customers')->assertOk()->assertInertia(fn (Assert $page) => $page->component('customers/index')
        ->has('customers.data', 2)
        ->where('customers.data.0.name', 'Farah Aziz')
        ->where('customers.data.0.id', $b->id)
        ->where('customers.data.0.open', true)
        ->has('customers.data.0.lines', 2)
        ->where('counts', ['all' => 2, 'open' => 1, 'new' => 1]));

    foreach (['maju' => 'Farah Aziz', '011-999 8888' => 'Kumar'] as $q => $name) {
        $this->get('/customers?q='.urlencode($q))->assertInertia(fn (Assert $page) => $page->has('customers.data', 1)->where('customers.data.0.name', $name));
    }
    $this->get('/customers?view=new')->assertInertia(fn (Assert $page) => $page->has('customers.data', 1)->where('customers.data.0.name', 'Kumar'));
});

test('a customer page tells what happened on every line, newest first', function () {
    $me = User::factory()->create(['name' => 'Aina']);
    $a = chatWith('Farah', '60112223344', [[60, false]]);
    chatWith('Farah', '60112223344', [[5, false]]);
    Conversation::query()->update(['created_at' => now()->subDays(3)]);
    $a->tickets()->create(['subject' => 'Late parcel', 'priority' => 'high'])->resolve($me->id);

    $this->actingAs($me)->get("/customers/{$a->id}")->assertOk()->assertInertia(fn (Assert $page) => $page->component('customers/show')
        ->has('chats', 2)
        ->has('history', 4)
        ->where('history.3.kind', 'wrote')
        ->where('customer.messages', 2));

    $group = chatWith('Group', '60117777777', [[1, false]], ['is_group' => true]);
    $this->get("/customers/{$group->id}")->assertNotFound();
});

test('a person picks their language, and before signing in the browser is asked', function () {
    $this->get('/login', ['Accept-Language' => 'ms-MY,ms;q=0.9,en;q=0.8'])->assertSee('lang="ms"', false);
    config(['app.locale' => 'en']); // setLocale() above changed it for this whole test
    $this->get('/login', ['Accept-Language' => 'fr'])->assertSee('lang="en"', false);

    $me = User::factory()->create();
    $this->actingAs($me)->postJson('/locale', ['locale' => 'xx'])->assertUnprocessable();
    $this->postJson('/locale', ['locale' => 'ms'])->assertOk()->assertCookie('locale', 'ms');
    expect($me->fresh()->locale)->toBe('ms');

    $this->actingAs($me->fresh())->get('/tickets')->assertInertia(fn (Assert $page) => $page->where('locale', 'ms')->where('types.order', 'Pesanan'));
    $this->post('/labels', ['name' => ''])->assertSessionHasErrors(['name' => 'Ruangan nama wajib diisi.']);
});

test('addresses from before Settings was put together still lead somewhere', function () {
    $this->actingAs(User::factory()->create());

    foreach (['/lines' => 'lines', '/settings/profile' => 'account', '/settings/appearance' => 'account', '/settings/tokens' => 'connections', '/settings/ai-access' => 'connections', '/settings/alerts' => 'system'] as $old => $new) {
        $this->get($old)->assertRedirect("/settings/{$new}");
    }
});
