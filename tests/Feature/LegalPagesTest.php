<?php

use App\Services\SystemCheck;
use Illuminate\Support\Facades\Http;

test('the legal pages open without signing in, in the reader\'s language or the one in the link', function (string $path, string $en, string $ms) {
    config(['legal.company' => 'Acme Sdn Bhd']);

    $this->get($path)->assertOk()->assertSee('<h1', false)->assertSee($en)->assertDontSee($ms)->assertSee('Acme Sdn Bhd')->assertSee('lang=ms', false);
    $this->get($path, ['Accept-Language' => 'ms-MY,ms;q=0.9'])->assertSee($ms)->assertDontSee($en);
    $this->get("$path?lang=ms")->assertSee($ms)->assertDontSee($en);
    $this->get("$path?lang=en", ['Accept-Language' => 'ms-MY'])->assertSee($en)->assertDontSee($ms);
})->with([
    ['/privacy', 'Privacy policy', 'Dasar privasi'],
    ['/terms', 'Terms of service', 'Terma perkhidmatan'],
    ['/data-deletion', 'Delete your data', 'Padam data anda'],
]);

test('people are pointed to the contact address, or to the chat when none is set', function (string $path) {
    config(['legal.email' => 'privacy@example.com']);
    $this->get($path)->assertSee('mailto:privacy@example.com', false);

    config(['legal.email' => null]);
    $this->get($path)->assertDontSee('mailto:', false)->assertSee('WhatsApp number or email address where you contacted');
})->with(['/privacy', '/data-deletion']);

test('system check says when the contact address is missing', function () {
    Http::fake(['*' => Http::response(['ok' => true, 'sessions' => []])]);
    $item = fn () => collect(app(SystemCheck::class)->run())->flatMap(fn ($g) => $g['items'])->firstWhere('label', 'Privacy contact');

    config(['legal.email' => null]);
    expect($item())->status->toBe('warn')->fix->toContain('LEGAL_EMAIL');

    config(['legal.email' => 'privacy@example.com']);
    expect($item()['status'])->toBe('ok');
});
