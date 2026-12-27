<?php

use App\Models\Conversation;
use App\Models\Requester;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    Http::fake(['*' => Http::response(['status' => 'open'])]);
    Storage::fake('local');
});

function customerChat(array $with): Conversation
{
    return Conversation::create(['device_id' => line()->id, 'chat_jid' => fake()->uuid(), 'title' => 'Farah', 'status' => 'open', 'last_message_at' => now(), ...$with]);
}

test('a picture of a customer shows on every chat with them, and only on theirs', function () {
    $me = User::factory()->create();
    $one = customerChat(['phone' => '60112223344']);
    $two = customerChat(['phone' => '60112223344', 'last_message_at' => now()->subHour()]);
    customerChat(['phone' => null, 'email' => 'someone@example.com', 'last_message_at' => now()->subHours(2)]);
    customerChat(['phone' => null, 'is_group' => true, 'last_message_at' => now()->subHours(3)]);

    $this->actingAs($me)->post("/conversations/{$one->id}/photo", ['photo' => UploadedFile::fake()->image('a.jpg', 200, 200)])
        ->assertRedirect()->assertSessionHasNoErrors();

    $url = Requester::sole()->photoUrl();
    $this->get("/inbox/{$two->id}")->assertInertia(fn (Assert $page) => $page
        ->where('active.photo', $url)
        ->where('active.requester.profile.photo', $url)
        ->where('conversations.0.photo', $url)
        ->where('conversations.1.photo', $url)
        ->where('conversations.2.photo', null)
        ->where('conversations.3.photo', null));
    $this->get($url)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
});

test('a new picture replaces the old one, and it can be removed', function () {
    $me = User::factory()->create();
    $chat = customerChat(['phone' => null, 'email' => 'kumar@example.com']);
    $send = fn () => $this->actingAs($me)->post("/conversations/{$chat->id}/photo", ['photo' => UploadedFile::fake()->image('a.png', 50, 50)]);

    $send();
    $first = Requester::sole();
    $send();
    $second = $first->fresh();
    expect($second->photoUrl())->not->toBe($first->photoUrl());
    Storage::disk('local')->assertMissing($first->photo_path)->assertExists($second->photo_path);

    $this->delete("/conversations/{$chat->id}/photo")->assertRedirect();
    Storage::disk('local')->assertMissing($second->photo_path);
    expect($first->fresh()->photo_path)->toBeNull();
    $this->get("/customer-photos/{$first->id}")->assertNotFound();
});

test('only pictures are taken, only for one person, and only staff see them', function () {
    $me = User::factory()->create();
    $chat = customerChat(['phone' => '60112223344']);
    $group = customerChat(['is_group' => true]);

    // Named like a picture, but not one: what counts is what is in the file.
    $path = tempnam(sys_get_temp_dir(), 'photo');
    file_put_contents($path, '<svg onload="alert(1)"/>');
    $this->actingAs($me)->post("/conversations/{$chat->id}/photo", ['photo' => new UploadedFile($path, 'a.jpg', 'image/jpeg', null, true)])
        ->assertSessionHasErrors('photo');
    $this->post("/conversations/{$group->id}/photo", ['photo' => UploadedFile::fake()->image('a.jpg')])->assertStatus(422);

    $this->post("/conversations/{$chat->id}/photo", ['photo' => UploadedFile::fake()->image('a.jpg')]);
    auth()->logout();
    $this->get('/customer-photos/'.Requester::sole()->id)->assertRedirect('/login');
});

test('the picture is on Today, on the ticket board and in the list of customers too', function () {
    $me = User::factory()->create();
    $chat = customerChat(['phone' => '60112223344', 'assigned_user_id' => $me->id]);
    $chat->messages()->create(['message_id' => 'm1', 'from_me' => false, 'type' => 'text', 'body' => 'Hi', 'sent_at' => now()]);
    $chat->tickets()->create(['subject' => 'Late parcel', 'priority' => 'high']);
    $this->actingAs($me)->post("/conversations/{$chat->id}/photo", ['photo' => UploadedFile::fake()->image('a.jpg', 90, 90)]);
    $url = Requester::sole()->photoUrl();

    $this->get('/')->assertInertia(fn (Assert $page) => $page
        ->where('waiting.0.photo', $url)->where('tickets.items.0.photo', $url));
    $this->get('/tickets')->assertInertia(fn (Assert $page) => $page->where('columns.open.0.conversation.photo', $url));
    $this->get('/customers')->assertInertia(fn (Assert $page) => $page->where('customers.data.0.photo', $url));
    $this->get("/customers/{$chat->id}")->assertInertia(fn (Assert $page) => $page->where('customer.profile.photo', $url));
});
