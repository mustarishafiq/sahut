<?php

use App\Models\Conversation;
use App\Models\Device;
use App\Models\User;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

function line(array $attrs = []): Device
{
    $device = Device::create(['name' => 'Jualan', 'color' => 'teal', 'status' => 'open', 'webhook_secret' => Str::random(40), ...$attrs]);
    $device->update(['session_id' => 'cc-'.$device->id]);

    return $device;
}

function deliver(Device $device, array $payload, ?string $secret = null)
{
    $body = json_encode($payload);
    $sig = 'sha256='.hash_hmac('sha256', $body, $secret ?? $device->webhook_secret);

    return test()->call('POST', "/webhooks/gateway/{$device->id}", [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_X_NEXUS_SIGNATURE' => $sig,
    ], $body);
}

function incoming(array $extra = []): array
{
    return [
        'event' => 'message', 'id' => 'ABC123', 'chatId' => '60112223344@s.whatsapp.net', 'from' => '60112223344',
        'name' => 'Farah', 'isGroup' => false, 'fromMe' => false, 'type' => 'text', 'text' => 'Hai',
        'timestamp' => now()->timestamp, 'key' => ['remoteJid' => '60112223344@s.whatsapp.net', 'id' => 'ABC123', 'fromMe' => false],
        ...$extra,
    ];
}

test('guests go to the login page and signed-in staff to their work', function () {
    $this->get('/inbox')->assertRedirect(route('login'));
    $this->get('/')->assertRedirect(route('login'));

    $this->actingAs(User::factory()->create())
        ->get('/inbox')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('inbox')->where('active', null));
});

test('a signed incoming message opens a conversation once', function () {
    $device = line();

    deliver($device, incoming())->assertOk();
    deliver($device, incoming())->assertJson(['duplicate' => true]);

    $c = Conversation::sole();
    expect($c->title)->toBe('Farah')
        ->and($c->phone)->toBe('60112223344')
        ->and($c->unread_count)->toBe(1)
        ->and($c->messages()->count())->toBe(1)
        ->and($c->last_message_preview)->toBe('Hai');
});

test('a message with the wrong signature is refused', function () {
    deliver(line(), incoming(), 'wrong-secret')->assertUnauthorized();

    expect(Conversation::count())->toBe(0);
});

test('incoming media is stored and served only to signed-in staff', function () {
    Storage::fake('local');
    $device = line();

    deliver($device, incoming(['type' => 'image', 'text' => null, 'media' => ['mimetype' => 'image/jpeg', 'fileName' => null, 'size' => 3, 'base64' => base64_encode('abc')]]))->assertOk();

    $message = Conversation::sole()->messages()->sole();
    Storage::disk('local')->assertExists($message->media_path);
    $this->get(route('media.show', $message))->assertRedirect(route('login'));
    $this->actingAs(User::factory()->create())->get(route('media.show', $message))->assertOk();
});

test('a reply goes out through the conversation\'s own number and is saved', function () {
    Http::fake(['*/sessions/*/send' => Http::response(['ok' => true, 'id' => 'OUT1', 'key' => ['id' => 'OUT1'], 'timestamp' => now()->timestamp])]);
    $device = line();
    deliver($device, incoming())->assertOk();
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post('/conversations/'.Conversation::sole()->id.'/messages', ['text' => 'Boleh'])
        ->assertRedirect();

    Http::assertSent(fn (Request $r) => str_ends_with($r->url(), "/sessions/cc-{$device->id}/send")
        && $r['to'] === '60112223344@s.whatsapp.net' && $r['text'] === 'Boleh');
    $c = Conversation::sole();
    expect($c->assigned_user_id)->toBe($user->id)
        ->and($c->last_message_from_me)->toBeTrue()
        ->and($c->messages()->where('from_me', true)->value('wa_id'))->toBe('OUT1');
});

test('a reply to a number that is not connected shows why and saves nothing', function () {
    Http::fake(['*' => Http::response(['message' => 'not connected'], 409)]);
    $device = line();
    deliver($device, incoming())->assertOk();

    $this->actingAs(User::factory()->create())
        ->post('/conversations/'.Conversation::sole()->id.'/messages', ['text' => 'Boleh'])
        ->assertSessionHasErrors('text');

    expect(Conversation::sole()->messages()->count())->toBe(1);
});

test('the Inbox sends replies in the background and gets JSON back', function () {
    Http::fake(['*/sessions/*/send' => Http::response(['ok' => true, 'id' => 'OUT2', 'key' => ['id' => 'OUT2'], 'timestamp' => now()->timestamp])]);
    deliver(line(), incoming())->assertOk();
    $c = Conversation::sole();
    $this->actingAs(User::factory()->create());

    $id = $this->postJson("/conversations/{$c->id}/messages", ['text' => 'On the way'])->assertCreated()->json('id');
    expect($c->messages()->find($id)->body)->toBe('On the way');
});

test('a background reply that fails says why in JSON', function () {
    Http::fake(['*' => Http::response(['message' => 'not connected'], 409)]);
    deliver(line(), incoming())->assertOk();
    $c = Conversation::sole();
    $this->actingAs(User::factory()->create());

    $this->postJson("/conversations/{$c->id}/messages", ['text' => 'Again'])
        ->assertStatus(422)
        ->assertJsonPath('errors.text.0', 'This line is not connected to WhatsApp. Scan the QR code in Settings › Lines, then try again.');
});

test('the menu lists every line with its open conversations', function () {
    $line = line();
    deliver($line, incoming())->assertOk();
    $this->actingAs(User::factory()->create());

    $this->get('/inbox')->assertInertia(fn ($page) => $page->has('menuLines', 1)
        ->where('menuLines.0.name', $line->name)->where('menuLines.0.open_count', 1));
    Conversation::sole()->update(['status' => 'done']);
    $this->get('/reports')->assertInertia(fn ($page) => $page->where('menuLines.0.open_count', 0));
});
