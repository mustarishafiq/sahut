<?php

use App\Http\Controllers\CloudWebhookController;
use App\Models\Conversation;
use App\Models\Device;
use App\Models\User;
use App\Services\LineMonitor;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

function cloudLine(array $attrs = []): Device
{
    return Device::create(['channel' => 'whatsapp_cloud', 'external_id' => '1112223334', 'name' => 'Official', 'color' => 'moss', 'status' => 'open', 'phone' => '60311112222',
        'webhook_secret' => Str::random(40), 'checked_at' => now(), 'config' => ['waba_id' => '99887766', 'token' => 'TOKEN', 'app_secret' => 'APPSECRET'], ...$attrs]);
}

function meta(array $value, string $secret = 'APPSECRET', string $number = '1112223334', string $field = 'messages')
{
    $body = json_encode(['object' => 'whatsapp_business_account', 'entry' => [['id' => '99887766', 'changes' => [['field' => $field, 'value' => ['metadata' => ['phone_number_id' => $number], ...$value]]]]]]);

    return test()->call('POST', '/webhooks/whatsapp', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256='.hash_hmac('sha256', $body, $secret)], $body);
}

function metaText(array $extra = [], array $contact = []): array
{
    return [
        'contacts' => [['wa_id' => '60112223344', 'profile' => ['name' => 'Farah'], ...$contact]],
        'messages' => [['id' => 'wamid.1', 'from' => '60112223344', 'timestamp' => (string) now()->timestamp, 'type' => 'text', 'text' => ['body' => 'Hai'], ...$extra]],
    ];
}

test('Meta can verify the webhook only with our token', function () {
    $token = CloudWebhookController::verifyToken();

    $this->get("/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token={$token}&hub.challenge=4242")->assertOk()->assertSee('4242');
    $this->get('/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=4242')->assertForbidden();
});

test('a signed official message opens a chat once; a forged one is refused', function () {
    cloudLine();
    meta(metaText(), 'wrong')->assertUnauthorized();
    expect(Conversation::count())->toBe(0);

    meta(metaText())->assertOk();
    meta(metaText())->assertOk();
    $c = Conversation::sole();
    expect($c->phone)->toBe('60112223344')->and($c->title)->toBe('Farah')->and($c->unread_count)->toBe(1)->and($c->messages()->count())->toBe(1);
});

test('someone who hides their number keeps one chat and is answered by their user id', function () {
    Http::fake(['*/messages' => Http::response(['messages' => [['id' => 'wamid.out']]])]);
    cloudLine();
    $hidden = fn ($id) => ['contacts' => [['user_id' => 'MY.123', 'profile' => ['name' => 'Aina', 'username' => 'aina']]], 'messages' => [['id' => $id, 'from_user_id' => 'MY.123', 'timestamp' => (string) now()->timestamp, 'type' => 'text', 'text' => ['body' => 'Hi']]]];
    meta($hidden('a'))->assertOk();
    meta($hidden('b'))->assertOk();
    $c = Conversation::sole();
    expect($c->phone)->toBeNull();

    $this->actingAs(User::factory()->create())->postJson("/conversations/{$c->id}/messages", ['text' => 'Yes'])->assertCreated();
    Http::assertSent(fn (Request $r) => $r['recipient'] === 'MY.123' && ! isset($r['to']));
});

test('a file is fetched from Meta and stored, and the token never goes to another host', function () {
    Storage::fake('local');
    cloudLine();
    Http::fake([
        '*/MEDIA1' => Http::response(['url' => 'https://lookaside.fbsbx.com/file']),
        '*/MEDIA2' => Http::response(['url' => 'https://evil.example/file']),
        'lookaside.fbsbx.com/*' => Http::response('PDFDATA'),
    ]);
    meta(metaText(['type' => 'document', 'document' => ['id' => 'MEDIA1', 'mime_type' => 'application/pdf', 'filename' => 'invoice.pdf']]))->assertOk();
    meta(metaText(['id' => 'wamid.2', 'type' => 'image', 'image' => ['id' => 'MEDIA2', 'mime_type' => 'image/jpeg']]))->assertOk();

    [$doc, $image] = Conversation::sole()->messages()->orderBy('id')->get();
    expect(Storage::disk('local')->get($doc->media_path))->toBe('PDFDATA')->and($image->media_path)->toBeNull();
    Http::assertNotSent(fn (Request $r) => str_contains($r->url(), 'evil.example'));
});

test('a reply goes out through Meta and its delivery news only moves forward', function () {
    Http::fake(['*/1112223334/messages' => Http::response(['messages' => [['id' => 'wamid.out']]])]);
    cloudLine();
    meta(metaText());
    $c = Conversation::sole();
    $this->actingAs(User::factory()->create())->postJson("/conversations/{$c->id}/messages", ['text' => 'Boleh', 'quote_id' => $c->messages()->value('id')])->assertCreated();
    Http::assertSent(fn (Request $r) => $r->hasHeader('Authorization', 'Bearer TOKEN') && $r['to'] === '60112223344' && $r['text']['body'] === 'Boleh' && $r['context']['message_id'] === 'wamid.1');

    $status = fn ($s, $extra = []) => meta(['statuses' => [['id' => 'wamid.out', 'status' => $s, ...$extra]]])->assertOk();
    $status('read');
    $status('delivered');
    expect($c->messages()->where('wa_id', 'wamid.out')->value('status'))->toBe('read');
    $status('failed', ['errors' => [['code' => 131026, 'title' => 'Undeliverable']]]);
    expect($c->messages()->where('wa_id', 'wamid.out')->value('status'))->toBe('failed');
});

test('after 24 hours only an approved template goes out', function () {
    Http::fake([
        '*/message_templates*' => Http::response(['data' => [
            ['id' => '7', 'name' => 'follow_up', 'language' => 'ms', 'category' => 'UTILITY', 'components' => [['type' => 'BODY', 'text' => 'Hai {{1}}, tiket {{2}} siap.']]],
            ['id' => '8', 'name' => 'with_picture', 'language' => 'ms', 'category' => 'MARKETING', 'components' => [['type' => 'HEADER', 'format' => 'IMAGE'], ['type' => 'BODY', 'text' => 'X']]],
        ]]),
        '*/messages' => Http::response(['messages' => [['id' => 'wamid.t']]]),
    ]);
    cloudLine();
    meta(metaText(['timestamp' => (string) now()->subHours(25)->timestamp]));
    $c = Conversation::sole();
    $this->actingAs(User::factory()->create());

    $this->postJson("/conversations/{$c->id}/messages", ['text' => 'Late'])->assertStatus(422);
    Http::assertNothingSent();

    $this->getJson("/conversations/{$c->id}/templates")->assertOk()->assertJsonCount(1, 'templates')->assertJsonPath('templates.0.fields', ['1', '2']);
    $this->postJson("/conversations/{$c->id}/templates", ['template_id' => '7', 'values' => ['Farah', '#12']])->assertCreated();
    expect($c->messages()->where('from_me', true)->value('body'))->toBe('Hai Farah, tiket #12 siap.');
    Http::assertSent(fn (Request $r) => ($r['template']['components'][0]['parameters'][1]['text'] ?? null) === '#12');
});

test('an official line is saved only when Meta accepts it, and its secrets stay on the server', function () {
    $this->actingAs(User::factory()->create());
    $form = ['channel' => 'whatsapp_cloud', 'name' => 'Official', 'color' => 'moss', 'external_id' => '1112223334', 'waba_id' => '99887766', 'token' => 'SECRET-TOKEN', 'app_secret' => 'SECRET-APP'];

    Http::fakeSequence()
        ->push(['error' => ['code' => 190, 'message' => 'Bad token']], 401)
        ->push(['display_phone_number' => '+60 3-1111 2222', 'verified_name' => 'Kedai'])
        ->push(['success' => true]);
    $this->post('/lines/connected', $form)->assertSessionHasErrors('connection');
    expect(Device::count())->toBe(0);

    $this->post('/lines/connected', $form)->assertSessionHasNoErrors();
    expect(Device::sole()->phone)->toBe('60311112222');
    expect(DB::table('devices')->value('config'))->not->toContain('SECRET');
    foreach (['/settings/lines', '/inbox', '/tickets', '/customers', '/'] as $page) {
        $this->get($page)->assertOk()->assertDontSee('SECRET-TOKEN')->assertDontSee('SECRET-APP');
    }
});

test('an official line that Meta refuses is reported even while the gateway is down', function () {
    Http::fake(['graph.facebook.com/*' => Http::response(['error' => ['code' => 190]], 401), '*' => Http::response([], 500)]);
    $line = cloudLine(['checked_at' => now()->subHour(), 'offline_since' => now()->subMinutes(5)]);

    $report = app(LineMonitor::class)->check();

    expect($report['offline'])->toBe(['Official'])->and($line->fresh()->status)->toBe('error')->and($line->fresh()->last_error)->toContain('access token');
});

test('replies another app sends on the same number show in the chat', function () {
    Storage::fake('local');
    Http::fake();
    cloudLine();
    $standby = fn (array $value) => meta(['standby' => $value], field: 'standby')->assertOk();
    $echo = fn (string $id, array $message, array $extra = []) => $standby(['message_echoes' => [['id' => $id, 'timestamp' => (string) now()->timestamp, 'message' => ['messaging_product' => 'whatsapp', 'to' => '60112223344', ...$message], ...$extra]]]);

    meta(['standby' => metaText()], 'wrong', field: 'standby')->assertUnauthorized();
    $standby(metaText());
    $echo('wamid.bot', ['type' => 'text', 'text' => ['body' => 'Ada yang boleh dibantu?'], 'context' => ['message_id' => 'wamid.1']]);
    $echo('wamid.bot', ['type' => 'text', 'text' => ['body' => 'Ada yang boleh dibantu?']]);
    $standby(['statuses' => [['id' => 'wamid.bot', 'status' => 'read']]]);

    $c = Conversation::sole();
    $bot = $c->messages()->where('wa_id', 'wamid.bot')->sole();
    expect($c->unread_count)->toBe(1)->and($c->last_message_from_me)->toBeTrue()
        ->and($bot->toBubble())->toMatchArray(['from_me' => true, 'body' => 'Ada yang boleh dibantu?', 'quoted' => 'Hai', 'sender' => 'Another app', 'status' => 'read']);

    $echo('wamid.t', ['type' => 'template', 'template' => ['name' => 'promo', 'components' => [['type' => 'body', 'parameters' => [['type' => 'text', 'text' => 'Farah']]]]]],
        ['template' => ['components' => [['type' => 'BODY', 'text' => 'Hai {{1}}, jom tengok.'], ['type' => 'FOOTER', 'text' => 'Kedai']]]]);
    $echo('wamid.i', ['type' => 'interactive', 'interactive' => ['type' => 'button', 'body' => ['text' => 'Nak yang mana?'], 'action' => ['buttons' => [['type' => 'reply', 'reply' => ['id' => 'a', 'title' => '6 kotak']]]]]]);
    $echo('wamid.p', ['type' => 'image', 'image' => ['link' => 'https://shop.example/a.jpg', 'caption' => 'Pakej']]);
    $body = fn ($id) => $c->messages()->where('wa_id', $id)->value('body');
    expect($body('wamid.t'))->toBe("Hai Farah, jom tengok.\n\nKedai")
        ->and($body('wamid.i'))->toBe("Nak yang mana?\n\n• 6 kotak")
        ->and($body('wamid.p'))->toBe("Pakej\nhttps://shop.example/a.jpg");
    Http::assertNothingSent();
});

test('a chat another app starts is opened here, and the customer\'s answer joins it', function () {
    cloudLine();
    meta(['standby' => ['message_echoes' => [['id' => 'wamid.first', 'timestamp' => (string) now()->timestamp, 'message' => ['to' => '+60112223344', 'type' => 'text', 'text' => ['body' => 'Pesanan dihantar']]]]]], field: 'standby')->assertOk();
    meta(metaText())->assertOk();

    expect(Conversation::sole()->title)->toBe('Farah')->and(Conversation::sole()->messages()->count())->toBe(2);
});
