<?php

use App\Http\Middleware\AuthenticateMcpClient;
use App\Mcp\Documentation\McpV1Endpoints;
use App\Models\Conversation;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

const MCP_KEY = 'cc_mcp_test_key_0123456789abcdefghijklmnopqrstuv';

beforeEach(function () {
    Setting::put(AuthenticateMcpClient::KEY_HASH, hash('sha256', MCP_KEY));
});

function chat(array $attrs = []): Conversation
{
    return Conversation::create([
        'device_id' => line()->id, 'chat_jid' => '60112223344@s.whatsapp.net', 'title' => 'Farah', 'phone' => '60112223344',
        'status' => 'open', 'unread_count' => 2, 'last_message_at' => now(), 'last_message_preview' => 'Hai', 'last_message_from_me' => false,
        ...$attrs,
    ]);
}

function brain(): array
{
    return ['X-API-Key' => MCP_KEY, 'Accept' => 'application/json'];
}

test('the API refuses callers without a valid key or token, in the envelope', function () {
    $this->getJson('/api/mcp/v1/summary')->assertStatus(401)->assertJson(['success' => false]);
    $this->getJson('/api/mcp/v1/summary', ['X-API-Key' => 'wrong'])->assertStatus(401);
    $this->getJson('/api/mcp/v1/summary', ['Authorization' => 'Bearer 1|nope'])->assertStatus(401);
    $this->getJson('/api/health')->assertOk()->assertJsonPath('data.status', 'ok');
});

test('keys from .env work alongside the key made on screen', function () {
    config(['mcp.api_keys' => ['env-key-for-rotation-000000000000']]);

    $this->getJson('/api/mcp/v1/summary', ['X-API-Key' => 'env-key-for-rotation-000000000000'])->assertOk();
    $this->getJson('/api/mcp/v1/summary', brain())->assertOk();
});

test('every MCP route is in the catalog, and nothing else is', function () {
    $routes = collect(Route::getRoutes()->getRoutes())
        ->filter(fn ($r) => str_starts_with($r->uri(), 'api/mcp/v1/'))
        ->map(fn ($r) => collect($r->methods())->reject(fn ($m) => $m === 'HEAD')->first().' /'.$r->uri())
        ->sort()->values()->all();
    $catalog = collect(McpV1Endpoints::all())->map(fn ($e) => $e['method'].' '.$e['path'])->sort()->values()->all();

    expect($catalog)->toBe($routes);

    $this->getJson('/api/mcp/v1/catalog', brain())
        ->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonCount(count($routes), 'data')
        ->assertJsonStructure(['data' => [['method', 'path', 'description', 'auth', 'params', 'request_example', 'response_example', 'error_examples']]]);
});

test('conversations list pages, filters, and never carries user-id fields', function () {
    $staff = User::factory()->create(['name' => 'Hafiz']);
    chat(['assigned_user_id' => $staff->id]);
    chat(['chat_jid' => '60119998888@s.whatsapp.net', 'title' => 'Ali', 'phone' => '60119998888', 'status' => 'done', 'unread_count' => 0]);

    $res = $this->getJson('/api/mcp/v1/conversations?status=open&per_page=10', brain())
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('meta.per_page', 10)
        ->assertJsonPath('data.0.name', 'Farah')
        ->assertJsonPath('data.0.handled_by', 'Hafiz')
        ->assertJsonPath('data.0.waiting_reply', true);

    expect(array_keys($res->json('data.0')))->not->toContain('user_id', 'assigned_to', 'assigned_user_id', 'created_by', 'email');

    $this->getJson('/api/mcp/v1/conversations?search=0119998', brain())->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.name', 'Ali');
    $this->getJson('/api/mcp/v1/conversations?status=bogus', brain())->assertStatus(422)->assertJson(['success' => false]);
    $this->getJson('/api/mcp/v1/conversations/999', brain())->assertStatus(404)->assertJson(['success' => false, 'message' => 'Not found.']);
});

test('the MCP key can mark done and assign a chat', function () {
    $staff = User::factory()->create(['name' => 'Hafiz']);
    $c = chat();

    $this->patchJson("/api/mcp/v1/conversations/{$c->id}", ['status' => 'done', 'handled_by_id' => $staff->id], brain())
        ->assertOk()
        ->assertJsonPath('data.status', 'done')
        ->assertJsonPath('data.handled_by', 'Hafiz');

    $this->patchJson("/api/mcp/v1/conversations/{$c->id}", [], brain())->assertStatus(422);
});

test('the MCP key may only reply once an admin allows it, and is signed AI assistant', function () {
    Http::fake(['*/send' => Http::response(['id' => 'OUT1', 'timestamp' => now()->timestamp, 'key' => ['id' => 'OUT1']])]);
    $c = chat();

    $this->postJson("/api/mcp/v1/conversations/{$c->id}/messages", ['text' => 'Boleh'], brain())
        ->assertStatus(403)->assertJson(['success' => false]);
    Http::assertNothingSent();

    Setting::put(AuthenticateMcpClient::ALLOW_AI_SEND, '1');
    $this->postJson("/api/mcp/v1/conversations/{$c->id}/messages", ['text' => 'Boleh'], brain())
        ->assertCreated()
        ->assertJsonPath('data.sender', 'AI assistant')
        ->assertJsonPath('data.written_via', 'ai');

    expect($c->messages()->sole())->via->toBe('ai')->user_id->toBeNull();
    expect($c->fresh()->last_message_preview)->toBe('Boleh');
});

test('a staff token acts as that person and can reply without the AI switch', function () {
    Http::fake(['*/send' => Http::response(['id' => 'OUT2', 'timestamp' => now()->timestamp, 'key' => ['id' => 'OUT2']])]);
    $staff = User::factory()->create(['name' => 'Hafiz']);
    $token = $staff->createToken('n8n')->plainTextToken;
    $c = chat();

    $this->postJson("/api/mcp/v1/conversations/{$c->id}/messages", ['text' => 'Saya bantu'], ['Authorization' => "Bearer {$token}"])
        ->assertCreated()
        ->assertJsonPath('data.sender', 'Hafiz')
        ->assertJsonPath('data.written_via', 'api');

    expect($c->fresh()->assigned_user_id)->toBe($staff->id);
});

test('a reply on an offline line fails with the gateway reason and is not stored', function () {
    Http::fake(['*/send' => Http::response(['error' => 'not connected'], 409)]);
    Setting::put(AuthenticateMcpClient::ALLOW_AI_SEND, '1');
    $c = chat();

    $this->postJson("/api/mcp/v1/conversations/{$c->id}/messages", ['text' => 'Hai'], brain())
        ->assertStatus(422)
        ->assertJsonPath('success', false)
        ->assertJsonPath('message', fn ($m) => str_contains($m, 'not connected'));

    expect($c->messages()->count())->toBe(0);
});

test('summary, lines, agents and alerts answer in the envelope', function () {
    User::factory()->create(['name' => 'Hafiz']);
    chat();

    $this->getJson('/api/mcp/v1/summary', brain())->assertOk()->assertJsonPath('data.open', 1)->assertJsonPath('data.unread_messages', 2);
    $this->getJson('/api/mcp/v1/lines', brain())->assertOk()->assertJsonPath('data.0.online', true);
    $agents = $this->getJson('/api/mcp/v1/agents', brain())->assertOk()->assertJsonPath('data.0.name', 'Hafiz');
    expect(array_keys($agents->json('data.0')))->not->toContain('email');
    $this->getJson('/api/mcp/v1/alerts', brain())->assertOk()->assertJsonPath('meta.total', 0);
});

test('settings make an MCP key and a token, each shown once', function () {
    Setting::put(AuthenticateMcpClient::KEY_HASH, null);
    $user = User::factory()->create();

    $this->actingAs($user)->get('/settings/connections')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('settings/connections')->where('mcp.has_key', false));
    $this->actingAs($user)->get('/settings/connections')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('settings/connections'));

    $this->actingAs($user)->post('/settings/api/mcp-key')->assertRedirect();
    $hash = Setting::get(AuthenticateMcpClient::KEY_HASH);
    expect($hash)->toHaveLength(64);

    $this->actingAs($user)->post('/settings/api/tokens', ['name' => 'Skrip laporan'])->assertRedirect();
    expect($user->tokens()->sole()->name)->toBe('Skrip laporan');

    $this->actingAs($user)->delete('/settings/api/tokens/'.$user->tokens()->sole()->id);
    expect($user->tokens()->count())->toBe(0);

    $this->actingAs($user)->put('/settings/api/mcp-send', ['allow_send' => true]);
    expect(Setting::get(AuthenticateMcpClient::ALLOW_AI_SEND))->toBe('1');
});

test('the message feed gives new incoming messages after an id, oldest first, with their chat', function () {
    $c = chat();
    $make = fn ($text, $fromMe = false) => $c->messages()->create(['from_me' => $fromMe, 'type' => 'text', 'body' => $text, 'sender_name' => 'Farah', 'status' => $fromMe ? 'sent' : 'received', 'sent_at' => now()]);
    $first = $make('Hai');
    $make('Kami balas', true);
    $make('Harga?');

    $res = $this->getJson('/api/mcp/v1/messages', brain())->assertOk()->assertJsonCount(2, 'data');
    expect($res->json('data.*.text'))->toBe(['Hai', 'Harga?'])
        ->and($res->json('data.0.conversation.name'))->toBe('Farah')
        ->and($res->json('meta.last_id'))->toBe($first->id + 2);

    $this->getJson("/api/mcp/v1/messages?after_id={$first->id}", brain())->assertJsonPath('data.0.text', 'Harga?')->assertJsonCount(1, 'data');
    $this->getJson('/api/mcp/v1/messages?after_id='.($first->id + 2), brain())->assertJsonCount(0, 'data')->assertJsonPath('meta.last_id', $first->id + 2);
    $this->getJson('/api/mcp/v1/messages?direction=all', brain())->assertJsonCount(3, 'data');
});

test('sending to a number opens a chat, and later messages to that number reuse it', function () {
    Http::fake(['*/send' => Http::sequence()
        ->push(['id' => 'OUT3', 'timestamp' => now()->timestamp, 'key' => ['id' => 'OUT3']])
        ->push(['id' => 'OUT3B', 'timestamp' => now()->timestamp, 'key' => ['id' => 'OUT3B']])]);
    $staff = User::factory()->create(['name' => 'Hafiz']);
    $token = $staff->createToken('n8n')->plainTextToken;
    $device = line();

    $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => '012-777 8888', 'text' => 'Order posted'], ['Authorization' => "Bearer {$token}"])
        ->assertCreated()
        ->assertJsonPath('data.sender', 'Hafiz')
        ->assertJsonPath('data.conversation.phone', '60127778888')
        ->assertJsonPath('data.conversation.line.id', $device->id);

    $c = Conversation::sole();
    expect($c)->chat_jid->toBe('60127778888@s.whatsapp.net')->status->toBe('open')->assigned_user_id->toBe($staff->id);
    Http::assertSent(fn ($r) => $r['to'] === '60127778888@s.whatsapp.net' && $r['text'] === 'Order posted');

    // A chat WhatsApp gave a hidden @lid id is found by its phone number.
    $c->update(['chat_jid' => '123456789@lid']);
    $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => '60127778888', 'text' => 'Tracking: X1'], ['Authorization' => "Bearer {$token}"])->assertCreated();
    expect(Conversation::count())->toBe(1)->and($c->messages()->count())->toBe(2);
});

test('sending to a number needs the AI switch for the MCP key, and a real phone number', function () {
    Http::fake(['*/send' => Http::response(['id' => 'OUT4', 'timestamp' => now()->timestamp, 'key' => ['id' => 'OUT4']])]);
    $device = line();

    $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => '60127778888', 'text' => 'Hi'], brain())->assertStatus(403);
    Setting::put(AuthenticateMcpClient::ALLOW_AI_SEND, '1');
    $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => '12', 'text' => 'Hi'], brain())->assertStatus(422)->assertJsonPath('success', false);
    $this->postJson('/api/mcp/v1/lines/999/messages', ['to' => '60127778888', 'text' => 'Hi'], brain())->assertStatus(404);
    Http::assertNothingSent();

    $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => '60127778888', 'text' => 'Hi'], brain())
        ->assertCreated()->assertJsonPath('data.sender', 'AI assistant');
});

test('a number that is not on WhatsApp leaves no empty chat behind', function () {
    Http::fake(['*/send' => Http::response(['message' => '60127778888 is not on WhatsApp'], 422)]);
    Setting::put(AuthenticateMcpClient::ALLOW_AI_SEND, '1');

    $this->postJson('/api/mcp/v1/lines/'.line()->id.'/messages', ['to' => '60127778888', 'text' => 'Hi'], brain())
        ->assertStatus(422)
        ->assertJsonPath('message', '60127778888 is not on WhatsApp');

    expect(Conversation::count())->toBe(0);
});

test('each line may send to numbers only so often an hour', function () {
    Http::fake(['*/send' => Http::sequence()
        ->push(['id' => 'OUT5', 'timestamp' => now()->timestamp, 'key' => ['id' => 'OUT5']])
        ->push(['id' => 'OUT6', 'timestamp' => now()->timestamp, 'key' => ['id' => 'OUT6']])]);
    Setting::put(AuthenticateMcpClient::ALLOW_AI_SEND, '1');
    config(['mcp.send_to_number_per_hour' => 2]);
    $device = line();

    foreach (['60120000001', '60120000002'] as $to) {
        $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => $to, 'text' => 'Hi'], brain())->assertCreated();
    }
    $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => '60120000003', 'text' => 'Hi'], brain())
        ->assertStatus(429)
        ->assertJsonPath('message', fn ($m) => str_contains($m, 'does not send in bulk'));

    expect(Conversation::count())->toBe(2);
    Http::assertSentCount(2);
});

test('a customer answering from a hidden @lid id lands in the chat opened by phone number', function () {
    $device = line();
    $c = chat(['device_id' => $device->id, 'chat_jid' => '60127778888@s.whatsapp.net', 'phone' => '60127778888']);

    $body = ['event' => 'message', 'session' => $device->session_id, 'id' => 'IN9', 'chatId' => '99887766@lid', 'from' => '60127778888',
        'name' => 'Farah', 'isGroup' => false, 'fromMe' => false, 'type' => 'text', 'text' => 'Thanks!', 'timestamp' => now()->timestamp];
    $json = json_encode($body);
    $this->call('POST', "/webhooks/gateway/{$device->id}", server: [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_X_NEXUS_SIGNATURE' => 'sha256='.hash_hmac('sha256', $json, $device->webhook_secret),
    ], content: $json)->assertOk();

    expect(Conversation::count())->toBe(1)->and($c->messages()->sole()->body)->toBe('Thanks!');
});

test('a line lists its groups, and a message goes to a group by its id', function () {
    Http::fake([
        '*/groups' => Http::response(['groups' => [
            ['id' => '120363000000000001@g.us', 'name' => 'IT Support', 'size' => 14, 'onlyAdminsCanSend' => false],
            ['id' => '120363000000000002@g.us', 'name' => 'Announcements', 'size' => 80, 'onlyAdminsCanSend' => true],
        ]]),
        '*/send' => Http::response(['id' => 'OUT7', 'timestamp' => now()->timestamp, 'key' => ['id' => 'OUT7']]),
    ]);
    Setting::put(AuthenticateMcpClient::ALLOW_AI_SEND, '1');
    $device = line();
    $known = chat(['device_id' => $device->id, 'chat_jid' => '120363000000000002@g.us', 'title' => 'Announcements', 'phone' => null, 'is_group' => true]);

    $this->getJson("/api/mcp/v1/lines/{$device->id}/groups", brain())
        ->assertOk()
        ->assertJsonPath('data.0.name', 'IT Support')
        ->assertJsonPath('data.0.conversation_id', null)
        ->assertJsonPath('data.1.only_admins_can_send', true)
        ->assertJsonPath('data.1.conversation_id', $known->id);

    $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => '120363000000000001@g.us', 'text' => 'Server back up'], brain())
        ->assertCreated()
        ->assertJsonPath('data.conversation.name', 'IT Support')
        ->assertJsonPath('data.conversation.is_group', true)
        ->assertJsonPath('data.conversation.group_id', '120363000000000001@g.us');
    Http::assertSent(fn ($r) => str_ends_with($r->url(), '/send') && $r['to'] === '120363000000000001@g.us');

    // A group the line is not in is refused before anything is sent.
    $this->postJson("/api/mcp/v1/lines/{$device->id}/messages", ['to' => '120363000000000009@g.us', 'text' => 'Hi'], brain())
        ->assertStatus(422)
        ->assertJsonPath('message', fn ($m) => str_contains($m, 'is not in the group'));
    expect(Conversation::where('chat_jid', '120363000000000009@g.us')->exists())->toBeFalse();
});

test('group chats take the group name the gateway sends', function () {
    $device = line();
    $body = ['event' => 'message', 'session' => $device->session_id, 'id' => 'G1', 'chatId' => '120363000000000001@g.us', 'from' => '60112223344',
        'name' => 'Farah', 'isGroup' => true, 'fromMe' => false, 'type' => 'text', 'text' => 'Printer down', 'timestamp' => now()->timestamp,
        'chatName' => 'IT Support'];
    $json = json_encode($body);
    $this->call('POST', "/webhooks/gateway/{$device->id}", server: [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_X_NEXUS_SIGNATURE' => 'sha256='.hash_hmac('sha256', $json, $device->webhook_secret),
    ], content: $json)->assertOk();

    expect(Conversation::sole())->title->toBe('IT Support')->is_group->toBeTrue();
});

test('a message file downloads through the API, and its row gives the path', function () {
    Storage::fake('local');
    Storage::disk('local')->put('media/vn.ogg', 'OggS-bytes');
    $c = chat();
    $voice = $c->messages()->create(['from_me' => false, 'type' => 'audio', 'body' => null, 'media_path' => 'media/vn.ogg', 'media_mime' => 'audio/ogg', 'media_name' => 'voice.ogg', 'media_size' => 10, 'status' => 'received', 'sent_at' => now()]);
    $lost = $c->messages()->create(['from_me' => false, 'type' => 'image', 'media_mime' => 'image/jpeg', 'status' => 'received', 'sent_at' => now()]);
    $text = $c->messages()->create(['from_me' => false, 'type' => 'text', 'body' => 'Hai', 'status' => 'received', 'sent_at' => now()]);

    $feed = $this->getJson('/api/mcp/v1/messages', brain())->assertOk();
    expect($feed->json('data.0.attachment.download'))->toBe("/api/mcp/v1/messages/{$voice->id}/media")
        ->and($feed->json('data.1.attachment.download'))->toBeNull()
        ->and($feed->json('data.2.attachment'))->toBeNull();

    $res = $this->get("/api/mcp/v1/messages/{$voice->id}/media", brain())->assertOk();
    expect($res->streamedContent())->toBe('OggS-bytes')
        ->and($res->headers->get('Content-Type'))->toBe('audio/ogg')
        ->and($res->headers->get('Content-Disposition'))->toContain('voice.ogg');

    $this->getJson("/api/mcp/v1/messages/{$lost->id}/media", brain())->assertStatus(404)->assertJsonPath('success', false);
    $this->getJson("/api/mcp/v1/messages/{$text->id}/media", brain())->assertStatus(404)->assertJsonPath('message', 'This message has no file.');
    $this->get("/api/mcp/v1/messages/{$voice->id}/media")->assertStatus(401);
});
