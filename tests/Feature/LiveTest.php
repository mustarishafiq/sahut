<?php

use App\Models\Requester;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

test('Live shows who waits first, then chats answered lately, each with its last messages', function () {
    $this->freezeSecond();
    $aina = User::factory()->create(['name' => 'Aina']);
    chatWith('Answered', '60120000002', [[70, false], [65, false], [50, false], [40, true]]);
    chatWith('Short', '60120000003', [[5, false]]);
    Requester::create(['phone' => '60120000003', 'photo_path' => 'customers/short.jpg']);
    chatWith('Long', '60120000001', [[90, false], [20, false]], ['assigned_user_id' => $aina->id]);
    chatWith('Old', '60120000004', [[400, false], [390, true]]);

    $this->actingAs($aina)->get('/live')->assertOk()->assertInertia(fn (Assert $page) => $page->component('live')
        ->has('chats', 3)
        ->where('chats.0.name', 'Long')
        ->where('chats.0.since', now()->subMinutes(90)->toImmutable()->toIso8601String())
        ->where('chats.0.assignee.name', 'Aina')
        ->where('chats.1.name', 'Short')
        ->where('chats.0.photo', null)->where('chats.1.photo', fn (?string $url) => str_starts_with((string) $url, '/customer-photos/'))
        ->where('chats.2.name', 'Answered')->where('chats.2.since', null)
        ->has('chats.2.messages', 2)->where('chats.2.messages.1.mine', true)
        ->where('counts', ['waiting' => 2, 'late' => 1, 'talking' => 1])
        ->where('team.0.waiting', 1));
});

test('a customer whose reply failed is still waiting on Live', function () {
    $chat = chatWith('Kumar', '60120000001', [[20, false], [10, true]], ['last_message_from_me' => false]);
    $chat->messages()->where('from_me', true)->update(['status' => 'failed']);

    $this->actingAs(User::factory()->create())->get('/live')->assertInertia(fn (Assert $page) => $page
        ->where('counts.waiting', 1)->where('chats.0.messages.1.failed', true));
});

test('the pulse changes with a new message, and is only for people signed in', function () {
    $this->getJson('/live/pulse')->assertUnauthorized();

    $chat = chatWith('Kumar', '60120000001', [[20, false]]);
    $this->actingAs(User::factory()->create());
    $before = $this->getJson('/live/pulse')->assertOk()->json('pulse');
    expect($this->getJson('/live/pulse')->json('pulse'))->toBe($before);

    $chat->messages()->create(['from_me' => true, 'type' => 'text', 'body' => 'x', 'status' => 'sent', 'sent_at' => now()]);
    expect($this->getJson('/live/pulse')->json('pulse'))->not->toBe($before);
});

test('demo:live refuses where there is no demo shop', function () {
    line();
    $this->artisan('demo:live')->assertFailed();
    $this->assertDatabaseCount('messages', 0);
});
