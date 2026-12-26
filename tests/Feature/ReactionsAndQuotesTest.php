<?php

use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

test('a reaction sits on the message it reacts to and is never a message of its own', function () {
    $device = line();
    deliver($device, incoming(['id' => 'OURS', 'fromMe' => true, 'text' => 'dah tau']))->assertOk();
    $conversation = Conversation::first();
    $unread = $conversation->unread_count;

    deliver($device, incoming(['id' => 'R1', 'type' => 'reaction', 'text' => '😂', 'reaction' => ['id' => 'OURS', 'emoji' => '😂']]))->assertOk();
    // Changing it replaces theirs, and the same reaction delivered twice is still one.
    deliver($device, incoming(['id' => 'R2', 'type' => 'reaction', 'text' => '😂', 'reaction' => ['id' => 'OURS', 'emoji' => '😂']]))->assertOk();

    expect(Message::count())->toBe(1)
        ->and(Message::first()->toBubble()['reactions'])->toBe([['emoji' => '😂', 'by' => 'Farah']])
        ->and($conversation->fresh()->unread_count)->toBe($unread);

    // An empty reaction takes it back.
    deliver($device, incoming(['id' => 'R3', 'type' => 'reaction', 'text' => '', 'reaction' => ['id' => 'OURS', 'emoji' => '']]))->assertOk();
    expect(Message::first()->toBubble()['reactions'])->toBe([]);

    // A reaction to a message we never saw is dropped.
    deliver($device, incoming(['id' => 'R4', 'type' => 'reaction', 'text' => '👍', 'reaction' => ['id' => 'UNKNOWN', 'emoji' => '👍']]))->assertOk();
    expect(Message::count())->toBe(1);
});

test('a GIF is kept as a GIF, and a video WhatsApp would not give us is still in the chat', function () {
    $device = line();
    deliver($device, incoming(['id' => 'G1', 'type' => 'video', 'text' => null, 'media' => ['mimetype' => 'video/mp4', 'gif' => true, 'size' => 3, 'base64' => base64_encode('gif')]]))->assertOk();
    deliver($device, incoming(['id' => 'V1', 'type' => 'video', 'text' => null, 'media' => ['mimetype' => 'video/mp4', 'size' => 900, 'skipped' => 'Could not download: 410']]))->assertOk();

    $gif = Message::where('wa_id', 'G1')->first();
    $video = Message::where('wa_id', 'V1')->first();
    expect($gif->type)->toBe('gif')->and($gif->media_path)->not->toBeNull()
        ->and($video->type)->toBe('video')
        ->and($video->toBubble()['media'])->toMatchArray(['url' => null, 'mime' => 'video/mp4']);
});

test('a reply can quote a message of the same chat', function () {
    Http::fake(['*/sessions/*/send' => Http::response(['ok' => true, 'id' => 'OUT9', 'key' => ['id' => 'OUT9'], 'timestamp' => now()->timestamp])]);
    $device = line();
    deliver($device, incoming(['text' => 'Boleh hantar esok?']))->assertOk();
    $conversation = Conversation::first();
    $quoted = Message::first();

    $this->actingAs(User::factory()->create())
        ->postJson("/conversations/{$conversation->id}/messages", ['text' => 'Boleh', 'quote_id' => $quoted->id])
        ->assertCreated();

    Http::assertSent(fn (Request $r) => $r['quoted']['key']['id'] === 'ABC123' && $r['quoted']['message']['conversation'] === 'Boleh hantar esok?');
    expect(Message::where('wa_id', 'OUT9')->first()->quoted_text)->toBe('Boleh hantar esok?');
});

test('a reply cannot quote a message from another chat', function () {
    Http::fake(['*/sessions/*/send' => Http::response(['ok' => true, 'id' => 'OUT8', 'key' => ['id' => 'OUT8'], 'timestamp' => now()->timestamp])]);
    $device = line();
    deliver($device, incoming())->assertOk();
    deliver($device, incoming(['id' => 'OTHER', 'chatId' => '60199999999@s.whatsapp.net', 'from' => '60199999999']))->assertOk();
    $first = Conversation::where('chat_jid', '60112223344@s.whatsapp.net')->first();
    $elsewhere = Message::where('wa_id', 'OTHER')->first();

    $this->actingAs(User::factory()->create())
        ->postJson("/conversations/{$first->id}/messages", ['text' => 'Hi', 'quote_id' => $elsewhere->id])
        ->assertCreated();

    Http::assertSent(fn (Request $r) => ! isset($r['quoted']));
});
