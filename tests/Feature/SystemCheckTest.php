<?php

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Setting;
use App\Models\User;
use App\Services\SystemCheck;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

/** One check from the System check page, found by its label. */
function systemItem(array $groups, string $label): array
{
    return collect($groups)->flatMap(fn ($g) => $g['items'])->firstWhere('label', $label);
}

test('the system check page is for signed-in staff', function () {
    Http::fake(['*' => Http::response(['ok' => true, 'sessions' => []])]);

    $this->get(route('system.check'))->assertRedirect(route('login'));
    $this->actingAs(User::factory()->create())->get(route('system.check'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('settings/system')->missing('check')->has('alerts')
            ->loadDeferredProps(fn (Assert $page) => $page->has('check.groups', 5)->has('check.at')));
});

test('a gateway that is down or refuses the token fails with how to fix it', function () {
    Http::fake(['*' => Http::response(['message' => 'Invalid gateway token'], 401)]);

    $item = systemItem(app(SystemCheck::class)->run(), 'WhatsApp Gateway');

    expect($item['status'])->toBe('fail')
        ->and($item['detail'])->toContain('token does not match')
        ->and($item['fix'])->toContain('WA_GATEWAY_TOKEN');
});

test('the scheduler check follows lines:check', function () {
    Http::fake(['*' => Http::response(['ok' => true, 'sessions' => []])]);

    expect(systemItem(app(SystemCheck::class)->run(), 'Scheduler')['status'])->toBe('fail');

    $this->artisan('lines:check')->assertOk();
    expect(systemItem(app(SystemCheck::class)->run(), 'Scheduler')['status'])->toBe('ok');

    Setting::put(SystemCheck::SCHEDULER_RAN, now()->subMinutes(10)->toIso8601String());
    expect(systemItem(app(SystemCheck::class)->run(), 'Scheduler'))
        ->status->toBe('fail')
        ->fix->toContain('schedule:run');
});

test('the files folder is checked by writing to it, and nothing is left behind', function () {
    Http::fake(['*' => Http::response(['ok' => true, 'sessions' => []])]);
    Storage::fake('local');

    $groups = app(SystemCheck::class)->run();
    expect(systemItem($groups, 'Files from chats')['status'])->toBe('ok')
        ->and(systemItem($groups, 'Showing files to staff')['status'])->toBe('ok');
    Storage::disk('local')->assertMissing('media/.system-check');
});

test('stored files are served with plain reads, even with a slash in the name', function () {
    Storage::fake('local');
    Storage::disk('local')->put('media/1/a.pdf', '%PDF-bytes');
    $device = Device::create(['name' => 'Jualan', 'color' => 'teal', 'status' => 'open', 'webhook_secret' => 'x']);
    $c = Conversation::create(['device_id' => $device->id, 'chat_jid' => '601@s.whatsapp.net', 'is_group' => false]);
    $m = $c->messages()->create(['from_me' => false, 'type' => 'document', 'media_path' => 'media/1/a.pdf', 'media_mime' => 'application/pdf', 'media_name' => 'Invoice 3/2026 ü.pdf', 'status' => 'received', 'sent_at' => now()]);

    $res = $this->actingAs(User::factory()->create())->get(route('media.show', $m))->assertOk();

    expect($res->streamedContent())->toBe('%PDF-bytes')
        ->and($res->headers->get('Content-Length'))->toBe('10')
        ->and($res->headers->get('Content-Type'))->toBe('application/pdf')
        ->and($res->headers->get('Content-Disposition'))->toStartWith('inline;')->toContain('Invoice 3-2026');
});
