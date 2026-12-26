<?php

use App\Models\Conversation;
use App\Models\Device;
use App\Models\LineAlert;
use App\Models\Setting;
use App\Models\User;
use App\Services\LineMonitor;
use App\Services\Telegram;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

function linked(string $name, string $phone): Device
{
    $d = Device::create(['name' => $name, 'color' => 'teal', 'phone' => $phone, 'status' => 'open', 'webhook_secret' => Str::random(40)]);
    $d->update(['session_id' => 'cc-'.$d->id]);

    return $d;
}

/** The gateway answers each session with the status in $GLOBALS['statuses'] (open when missing); sends succeed. */
function gatewayWith(array $statuses): void
{
    $GLOBALS['statuses'] = $statuses;
    Http::fake(function (Request $r) {
        $statuses = $GLOBALS['statuses'];
        if (str_contains($r->url(), 'api.telegram.org')) {
            return Http::response(['ok' => true]);
        }
        if (str_ends_with($r->url(), '/send')) {
            return Http::response(['ok' => true, 'id' => 'X']);
        }
        $id = basename(parse_url($r->url(), PHP_URL_PATH));

        return Http::response(['id' => $id, 'status' => $statuses[$id] ?? 'open', 'me' => null]);
    });
}

beforeEach(function () {
    config(['services.telegram.bot_token' => 'test-token', 'services.alerts.grace_minutes' => 2]);
    Setting::put(LineMonitor::IT_WHATSAPP, '60190000000');
    Setting::put(LineMonitor::TELEGRAM_CHAT, '-100123');
});

test('a number off past the grace period is reported through a number still online', function () {
    $sales = linked('Jualan', '60111111111');
    $care = linked('Khidmat', '60122222222');
    gatewayWith(["cc-{$sales->id}" => 'logged_out']);

    app(LineMonitor::class)->check();
    expect(LineAlert::count())->toBe(0); // within the grace period

    $this->travel(3)->minutes();
    app(LineMonitor::class)->check();
    app(LineMonitor::class)->check(); // told once, not every minute

    $alert = LineAlert::sole();
    expect($alert->channel)->toBe('whatsapp')->and($alert->via_device_id)->toBe($care->id)
        ->and($alert->message)->toContain('Jualan');
    Http::assertSent(fn (Request $r) => str_ends_with($r->url(), "/sessions/cc-{$care->id}/send") && $r['to'] === '60190000000');
});

test('when every number is off the alert goes to Telegram', function () {
    $sales = linked('Jualan', '60111111111');
    gatewayWith(["cc-{$sales->id}" => 'logged_out']);

    app(LineMonitor::class)->check();
    $this->travel(3)->minutes();
    app(LineMonitor::class)->check();

    expect(LineAlert::sole()->channel)->toBe('telegram');
    Http::assertSent(fn (Request $r) => str_contains($r->url(), 'api.telegram.org/bottest-token/sendMessage') && $r['chat_id'] === '-100123');
});

test('a number coming back is reported once', function () {
    $sales = linked('Jualan', '60111111111');
    linked('Khidmat', '60122222222');
    gatewayWith(["cc-{$sales->id}" => 'logged_out']);
    app(LineMonitor::class)->check();
    $this->travel(3)->minutes();
    app(LineMonitor::class)->check();

    $GLOBALS['statuses'] = [];
    app(LineMonitor::class)->check();
    app(LineMonitor::class)->check();

    expect(LineAlert::pluck('kind')->all())->toBe(['offline', 'online'])
        ->and($sales->fresh()->offline_since)->toBeNull();
});

test('a gateway that stays down is reported to Telegram', function () {
    linked('Jualan', '60111111111');
    Http::fake(function (Request $r) {
        if (str_contains($r->url(), 'api.telegram.org')) {
            return Http::response(['ok' => true]);
        }
        throw new ConnectionException('refused');
    });

    app(LineMonitor::class)->check();
    $this->travel(3)->minutes();
    app(LineMonitor::class)->check();
    app(LineMonitor::class)->check();

    expect(LineAlert::sole())->kind->toBe('gateway_down')->channel->toBe('telegram');
});

test('a number never linked, or unlinked on purpose, is not reported', function () {
    $new = Device::create(['name' => 'Baru', 'color' => 'teal', 'status' => 'not_linked', 'webhook_secret' => 'x']);
    $new->update(['session_id' => 'cc-'.$new->id]);
    gatewayWith(["cc-{$new->id}" => 'not_linked']);

    app(LineMonitor::class)->check();
    $this->travel(5)->minutes();
    app(LineMonitor::class)->check();

    expect(LineAlert::count())->toBe(0);
});

test('alert settings live in Settings › Alerts, and Lines shows only where alerts go', function () {
    $user = User::factory()->create();
    Setting::put(LineMonitor::IT_WHATSAPP, '60123456789');

    $this->actingAs($user)->get('/settings/system')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('settings/system')->where('alerts.it_whatsapp', '60123456789'));

    Http::fake(['*' => Http::response(['status' => 'open'])]);
    $this->actingAs($user)->get('/settings/lines')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('settings/lines')
            ->where('alerts.it_whatsapp', '60123456789')
            ->missing('alerts.recent'));

    $this->actingAs($user)->put('/settings/alerts', ['it_whatsapp' => '+60 19-888 7777', 'telegram_chat_id' => ''])->assertRedirect();
    expect(Setting::get(LineMonitor::IT_WHATSAPP))->toBe('60198887777');
});

test('Lines shows each line\'s messages per hour over the last two weeks, and its last message', function () {
    $this->travelTo(now()->setDate(2026, 12, 9)->setTime(10, 30));
    $line = linked('Sales', '60111111111');
    $chat = Conversation::create([
        'device_id' => $line->id, 'chat_jid' => '60112223344@s.whatsapp.net', 'title' => 'Farah', 'phone' => '60112223344', 'status' => 'open',
    ]);
    $at = fn (string $time, bool $fromMe) => $chat->messages()->create(['from_me' => $fromMe, 'body' => 'Hi', 'sent_at' => $time]);
    $at('2026-12-09 09:05:00', false);
    $at('2026-12-09 09:40:00', false);
    $at('2026-12-09 09:50:00', true);
    $at('2026-12-08 22:00:00', false);
    $at('2026-11-01 08:00:00', false); // older than two weeks

    Http::fake(['*' => Http::response(['status' => 'open'])]);
    $this->actingAs(User::factory()->create())->get('/settings/lines')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('settings/lines')
            ->where('devices.0.activity', [['2026-12-08 22', 1, 0], ['2026-12-09 09', 2, 1]])
            ->where('devices.0.last_message_at', '2026-12-09T09:50:00+00:00'));
});

test('the Telegram bot token can be set in Settings › Alerts, is kept encrypted and is used over .env', function () {
    $user = User::factory()->create();
    $token = '123456789:AAbbccddeeffgghhiijjkkllmmnnooppqq';
    gatewayWith([]);

    $this->actingAs($user)->put('/settings/alerts', ['telegram_chat_id' => '-100123', 'telegram_bot_token' => 'not-a-token'])
        ->assertSessionHasErrors('telegram_bot_token');

    $this->actingAs($user)->put('/settings/alerts', ['telegram_chat_id' => '-100123', 'telegram_bot_token' => $token])->assertRedirect();
    expect(Setting::get(Telegram::TOKEN))->not->toContain($token)
        ->and(Telegram::token())->toBe($token);

    // The page is told only that a token is saved, never the token.
    $this->actingAs($user)->get('/settings/system')
        ->assertInertia(fn (Assert $page) => $page->where('alerts.telegram_token', 'settings'))
        ->assertDontSee($token);

    // Left empty, the saved token stays.
    $this->actingAs($user)->put('/settings/alerts', ['telegram_chat_id' => '-100123', 'telegram_bot_token' => ''])->assertRedirect();
    expect(Telegram::token())->toBe($token);

    app(Telegram::class)->send('-100123', 'Hi');
    Http::assertSent(fn (Request $r) => str_contains($r->url(), "bot{$token}/sendMessage"));

    // Removed, .env is used again.
    $this->actingAs($user)->put('/settings/alerts', ['telegram_chat_id' => '-100123', 'remove_telegram_token' => true])->assertRedirect();
    expect(Telegram::token())->toBe('test-token')->and(Telegram::tokenSource())->toBe('env');
});
