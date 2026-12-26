<?php

use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

test('Live draws a question until it is answered, and leaves out answers from before the span', function () {
    $this->freezeSecond();
    $aina = User::factory()->create(['name' => 'Aina']);
    chatWith('Waiting', '60120000001', [[90, false], [20, false]]);
    // Asked before the span, answered inside it.
    $answered = chatWith('Answered', '60120000002', [[70, false], [65, false], [40, true]]);
    $answered->messages()->where('from_me', true)->update(['user_id' => $aina->id]);
    chatWith('Old', '60120000003', [[200, false], [190, true]]);

    $this->actingAs($aina)->get('/live')->assertOk()->assertInertia(fn (Assert $page) => $page->component('live')
        ->where('span', 60)
        ->has('exchanges', 2)
        ->where('exchanges.0.name', 'Waiting')->where('exchanges.0.end', null)
        ->where('exchanges.0.start', now()->subMinutes(90)->toImmutable()->toIso8601String())
        ->where('exchanges.1.name', 'Answered')->where('exchanges.1.by', 'Aina')
        ->where('exchanges.1.start', now()->subMinutes(70)->toImmutable()->toIso8601String())
        ->where('exchanges.1.end', now()->subMinutes(40)->toImmutable()->toIso8601String())
        ->where('figures.waiting', 1)->where('figures.late', 1)->where('figures.answered', 1)->where('figures.typical', 30)
        ->where('feed.0.name', 'Waiting'));

    $this->get('/live?span=180')->assertInertia(fn (Assert $page) => $page->where('span', 180)->has('exchanges', 2));
    $this->get('/live?span=5')->assertInertia(fn (Assert $page) => $page->where('span', 60));
});

test('a reply that failed does not count as an answer on Live', function () {
    $chat = chatWith('Kumar', '60120000001', [[20, false], [10, true]], ['last_message_from_me' => false]);
    $chat->messages()->where('from_me', true)->update(['status' => 'failed']);

    $this->actingAs(User::factory()->create())->get('/live')
        ->assertInertia(fn (Assert $page) => $page->has('exchanges', 1)->where('exchanges.0.end', null));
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
