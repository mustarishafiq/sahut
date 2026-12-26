<?php

use App\Models\Conversation;
use App\Models\Label;
use App\Models\Note;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

function convo(string $name): Conversation
{
    static $n = 0;
    $n++;

    return Conversation::create([
        'device_id' => line()->id, 'chat_jid' => "6011000000{$n}@s.whatsapp.net", 'title' => $name, 'phone' => "6011000000{$n}",
        'status' => 'open', 'last_message_at' => now()->subMinutes($n),
    ]);
}

beforeEach(fn () => Http::fake(['*' => Http::response(['status' => 'open'])]));

test('a label made from a chat is put on it, reused whatever its case, and filters the Inbox', function () {
    $user = User::factory()->create();
    $order = convo('Farah');
    $other = convo('Kumar');

    $this->actingAs($user)->post('/labels', ['name' => ' Order ', 'conversation_id' => $order->id])->assertRedirect();
    $this->actingAs($user)->post('/labels', ['name' => 'order', 'conversation_id' => $other->id])->assertRedirect();

    expect(Label::count())->toBe(1)
        ->and($order->labels->pluck('name')->all())->toBe(['Order'])
        ->and($other->labels()->count())->toBe(1);

    $other->labels()->detach();
    $label = Label::first();

    $this->actingAs($user)->get("/inbox?label={$label->id}")
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.label', $label->id)
            ->has('conversations', 1)
            ->where('conversations.0.id', $order->id)
            ->where('conversations.0.labels.0.name', 'Order')
            ->where('labels.0.name', 'Order'));
});

test('a chat\'s labels are set as a whole, and renamed or removed in Settings › Labels', function () {
    $user = User::factory()->create();
    $chat = convo('Farah');
    [$a, $b] = [Label::named('Order'), Label::named('Wholesale')];

    $this->actingAs($user)->put("/conversations/{$chat->id}/labels", ['label_ids' => [$a->id, $b->id]])->assertRedirect();
    expect($chat->labels()->count())->toBe(2);
    $this->actingAs($user)->put("/conversations/{$chat->id}/labels", ['label_ids' => [$b->id]]);
    expect($chat->labels()->pluck('name')->all())->toBe(['Wholesale']);

    $this->actingAs($user)->get('/settings/labels')
        ->assertInertia(fn (Assert $page) => $page->component('settings/labels')->where('labels.1.name', 'Wholesale')->where('labels.1.chats', 1));

    $this->actingAs($user)->patch("/labels/{$a->id}", ['name' => 'Wholesale'])->assertSessionHasErrors('name');
    $this->actingAs($user)->patch("/labels/{$a->id}", ['name' => 'Orders'])->assertRedirect();
    expect($a->fresh()->name)->toBe('Orders');

    $this->actingAs($user)->delete("/labels/{$b->id}")->assertRedirect();
    expect($chat->labels()->count())->toBe(0);
});

test('a note stays in Sahut, never goes to WhatsApp, and reaches the people it mentions', function () {
    $me = User::factory()->create(['name' => 'Aziz Rahman']);
    $nur = User::factory()->create(['name' => 'Nur Aisyah']);
    $nurul = User::factory()->create(['name' => 'Nur']);
    $chat = convo('Farah');

    $this->actingAs($me)->post("/conversations/{$chat->id}/notes", ['body' => 'Laptop is with the vendor. @nur aisyah can you call them? cc @Aziz Rahman'])
        ->assertRedirect();

    Http::assertNothingSent();
    $note = Note::first();
    // Mentioning yourself does nothing; "@Nur Aisyah" is not also read as "@Nur".
    expect($note->mentioned->pluck('id')->all())->toBe([$nur->id])
        ->and($chat->fresh()->last_message_preview)->toBeNull();

    $this->actingAs($nur)->get('/inbox?view=mentions')
        ->assertInertia(fn (Assert $page) => $page->where('counts.mentions', 1)->has('conversations', 1));
    $this->actingAs($nurul)->get('/inbox?view=mentions')
        ->assertInertia(fn (Assert $page) => $page->where('counts.mentions', 0)->has('conversations', 0));

    // Opening the chat shows the note and counts as seeing the mention.
    $this->actingAs($nur)->get("/inbox/{$chat->id}")
        ->assertInertia(fn (Assert $page) => $page
            ->where('active.notes.0.author.name', 'Aziz Rahman')
            ->where('active.notes.0.mine', false)
            ->where('counts.mentions', 0));
});

test('only the person who wrote a note can delete it', function () {
    $me = User::factory()->create();
    $other = User::factory()->create();
    $chat = convo('Farah');
    $note = $chat->notes()->create(['user_id' => $me->id, 'body' => 'Waiting on IT store']);

    $this->actingAs($other)->delete("/notes/{$note->id}")->assertForbidden();
    $this->actingAs($me)->delete("/notes/{$note->id}")->assertRedirect();
    expect(Note::count())->toBe(0);
});

test('a note needs text', function () {
    $this->actingAs(User::factory()->create())->post('/conversations/'.convo('Farah')->id.'/notes', ['body' => ' '])
        ->assertSessionHasErrors(['body' => 'Write a note first.']);
});
