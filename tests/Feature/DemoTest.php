<?php

use App\Models\Conversation;
use App\Models\User;
use App\Services\Demo;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;

beforeEach(function () {
    $this->demoPath = storage_path('framework/testing/demo-'.uniqid());
    config(['demo.enabled' => true, 'demo.path' => $this->demoPath]);
    $this->connection = config('database.default');
});

afterEach(function () {
    config(['database.default' => $this->connection]);
    File::deleteDirectory($this->demoPath);
});

/** Go in, and answer with this visitor's cookie from then on. */
function enterDemo($test): string
{
    $shop = $test->get('/demo')->assertRedirect('/')->getCookie(Demo::COOKIE, false)->getValue();
    $test->withUnencryptedCookie(Demo::COOKIE, $shop);

    return $shop;
}

test('there is no demo unless it is switched on', function () {
    config(['demo.enabled' => false]);

    $this->get('/demo')->assertNotFound();
    $this->get('/login')->assertInertia(fn ($page) => $page->where('demo', false));
});

test('a visitor goes straight in as the owner of their own copy', function () {
    $shop = enterDemo($this);

    $this->get('/')->assertOk()->assertInertia(fn ($page) => $page->component('today')->where('auth.user.name', 'Amir Hamzah')->where('demo', true));
    expect(config('database.connections.demo.database'))->toBe("{$this->demoPath}/shops/{$shop}/shop.sqlite");
});

test('a reply is kept, sent nowhere, and seen by nobody else', function () {
    $first = enterDemo($this);
    $this->get('/')->assertOk();
    $chat = Conversation::where('title', 'Hafiz Rosli')->firstOrFail();

    $this->post("/conversations/{$chat->id}/messages", ['text' => 'Hanya untuk saya'])->assertSessionHasNoErrors();
    expect($chat->messages()->where('body', 'Hanya untuk saya')->exists())->toBeTrue();
    Http::assertNothingSent();

    $this->app['auth']->forgetGuards();
    $second = app(Demo::class)->create();
    expect(app(Demo::class)->enter($second))->toBeTrue()
        ->and($second)->not->toBe($first)
        ->and(Conversation::where('title', 'Hafiz Rosli')->firstOrFail()->messages()->where('body', 'Hanya untuk saya')->exists())->toBeFalse();
});

test('a customer the visitor answered writes back', function () {
    enterDemo($this);
    $this->get('/')->assertOk();
    $chat = Conversation::where('title', 'Hafiz Rosli')->firstOrFail();
    $this->post("/conversations/{$chat->id}/messages", ['text' => 'Boleh']);

    $this->travel(8)->seconds();
    File::delete(File::glob("{$this->demoPath}/shops/*/answers"));
    $this->get('/live/pulse')->assertOk();

    expect($chat->fresh()->last_message_from_me)->toBeFalse();
});

test('connections, passwords, files and the server are out of reach', function () {
    enterDemo($this);
    $this->get('/')->assertOk();
    $chat = Conversation::where('title', 'Hafiz Rosli')->firstOrFail();

    foreach ([
        ['post', '/lines'], ['post', '/lines/connected'], ['put', '/settings/password'], ['delete', '/settings/account'],
        ['post', '/settings/api/tokens'], ['post', '/settings/api/mcp-key'], ['post', '/settings/team/invitations'],
        ['put', '/settings/alerts'], ['post', '/settings/alerts/test'], ['get', '/settings/system'], ['get', '/settings/security'],
        ['post', '/user/two-factor-authentication'],
    ] as [$method, $path]) {
        $this->json($method, $path)->assertForbidden();
    }
    $this->postJson("/conversations/{$chat->id}/messages", ['file' => UploadedFile::fake()->create('a.pdf', 3)])->assertForbidden();
    expect(User::count())->toBe(4);
});

test('leaving throws the copy away', function () {
    $shop = enterDemo($this);
    $this->get('/')->assertOk();

    $this->post('/logout')->assertRedirect('/login');
    $this->app->terminate();

    expect(File::exists("{$this->demoPath}/shops/{$shop}"))->toBeFalse();
});

test('a made-up or damaged cookie opens nothing', function (string $cookie) {
    $this->withUnencryptedCookie(Demo::COOKIE, $cookie)->get('/')->assertRedirect('/login');
})->with(['../models', '8b0f6a86-0000-4000-8000-000000000000']);

test('a refresh keeps the newest models and clears old copies', function () {
    $demo = app(Demo::class);
    $old = $demo->create();
    $new = $demo->create();
    touch("{$this->demoPath}/shops/{$old}/opened", time() - 4 * 3600);

    $demo->refresh();
    $demo->refresh();

    expect(File::glob("{$this->demoPath}/models/*"))->toHaveCount(2)
        ->and(File::exists("{$this->demoPath}/shops/{$old}"))->toBeFalse()
        ->and(File::exists("{$this->demoPath}/shops/{$new}"))->toBeTrue()
        ->and(config('database.default'))->toBe($this->connection);
});
