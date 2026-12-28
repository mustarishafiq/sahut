<?php

use App\Http\Controllers\CloudWebhookController;
use App\Http\Controllers\ConnectedLineController;
use App\Http\Controllers\ConversationController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\CustomerPhotoController;
use App\Http\Controllers\DeviceController;
use App\Http\Controllers\GatewayWebhookController;
use App\Http\Controllers\InboxController;
use App\Http\Controllers\InvitationController;
use App\Http\Controllers\LabelController;
use App\Http\Controllers\LiveController;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\MessageController;
use App\Http\Controllers\NoteController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\TemplateController;
use App\Http\Controllers\TicketController;
use App\Http\Controllers\TodayController;
use App\Services\Demo;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::post('locale', LocaleController::class)->middleware('throttle:30,1')->name('locale');

// The WhatsApp Gateway posts incoming messages here, signed with the number's secret (no session, no CSRF).
Route::post('webhooks/gateway/{device}', GatewayWebhookController::class)->name('webhooks.gateway');

// Meta posts messages for official WhatsApp lines here, signed with the Meta app's secret.
Route::get('webhooks/whatsapp', [CloudWebhookController::class, 'verify']);
Route::post('webhooks/whatsapp', [CloudWebhookController::class, 'receive'])->name('webhooks.whatsapp');

// Public pages for customers, also given to Meta for the official WhatsApp app. Text in resources/views/legal.
Route::view('privacy', 'legal.privacy')->name('legal.privacy');
Route::view('terms', 'legal.terms')->name('legal.terms');
Route::view('data-deletion', 'legal.data-deletion')->name('legal.data-deletion');

// An invite link: the only way to get an account, besides `php artisan sahut:owner`.
Route::middleware(['guest', 'throttle:30,1'])->group(function () {
    Route::get('invite/{token}', [InvitationController::class, 'show'])->name('invite.show');
    Route::post('invite/{token}', [InvitationController::class, 'accept'])->name('invite.accept');
});

// The door of the public demo (DEMO_MODE): makes a copy of the made-up shop for this visitor and goes in.
Route::get('demo', function (Request $request, Demo $demo) {
    abort_unless(Demo::on(), 404);
    $shop = $request->attributes->get(Demo::COOKIE) ?? $demo->create();

    return to_route('home')->withCookie(cookie(Demo::COOKIE, $shop, (int) config('demo.hours') * 60));
})->middleware('throttle:10,1')->name('demo');

Route::middleware(['auth'])->group(function () {
    Route::get('/', TodayController::class)->name('home');
    Route::get('live', LiveController::class)->name('live');
    Route::get('live/pulse', [LiveController::class, 'pulse'])->name('live.pulse');
    Route::redirect('dashboard', '/')->name('dashboard');

    Route::get('inbox/{conversation?}', [InboxController::class, 'index'])->name('inbox');
    Route::patch('conversations/{conversation}', [ConversationController::class, 'update'])->name('conversations.update');
    Route::post('conversations/{conversation}/messages', [MessageController::class, 'store'])->name('messages.store');
    Route::get('conversations/{conversation}/templates', [TemplateController::class, 'index'])->name('templates.index');
    Route::post('conversations/{conversation}/templates', [TemplateController::class, 'store'])->name('templates.store');
    Route::put('conversations/{conversation}/requester', [ConversationController::class, 'requester'])->name('conversations.requester');
    Route::post('conversations/{conversation}/photo', [CustomerPhotoController::class, 'store'])->name('customers.photo.store');
    Route::delete('conversations/{conversation}/photo', [CustomerPhotoController::class, 'destroy'])->name('customers.photo.destroy');
    Route::get('customer-photos/{requester}', [CustomerPhotoController::class, 'show'])->name('customers.photo');
    Route::put('conversations/{conversation}/labels', [ConversationController::class, 'labels'])->name('conversations.labels');
    Route::post('conversations/{conversation}/notes', [NoteController::class, 'store'])->name('notes.store');
    Route::delete('notes/{note}', [NoteController::class, 'destroy'])->name('notes.destroy');
    Route::get('tickets', [TicketController::class, 'index'])->name('tickets.index');
    Route::get('customers', [CustomerController::class, 'index'])->name('customers.index');
    Route::get('customers/{conversation}', [CustomerController::class, 'show'])->name('customers.show');
    Route::get('reports', ReportController::class)->name('reports');
    Route::post('conversations/{conversation}/tickets', [TicketController::class, 'store'])->name('tickets.store');
    Route::patch('tickets/{ticket}', [TicketController::class, 'update'])->name('tickets.update');
    Route::get('tickets/{ticket}/removal', [TicketController::class, 'removal'])->name('tickets.removal');
    Route::delete('tickets/{ticket}', [TicketController::class, 'destroy'])->name('tickets.destroy');
    Route::post('labels', [LabelController::class, 'store'])->name('labels.store');
    Route::get('media/{message}', [ConversationController::class, 'media'])->name('media.show');

    Route::redirect('lines', '/settings/lines');
    Route::get('settings/lines', [DeviceController::class, 'index'])->name('devices.index');

    // Changing lines and shared labels: owners and admins.
    Route::middleware('can:manage')->group(function () {
        Route::patch('labels/{label}', [LabelController::class, 'update'])->name('labels.update');
        Route::delete('labels/{label}', [LabelController::class, 'destroy'])->name('labels.destroy');
        Route::post('lines', [DeviceController::class, 'store'])->name('devices.store');
        Route::post('lines/connected', [ConnectedLineController::class, 'store'])->name('devices.connected.store');
        Route::put('lines/{device}/connection', [ConnectedLineController::class, 'update'])->name('devices.connected.update');
        Route::patch('lines/{device}', [DeviceController::class, 'update'])->name('devices.update');
        Route::patch('lines/{device}/auto-ticket', [DeviceController::class, 'autoTicket'])->name('devices.auto-ticket');
        Route::delete('lines/{device}', [DeviceController::class, 'destroy'])->name('devices.destroy');
        Route::get('lines/{device}/status', [DeviceController::class, 'status'])->name('devices.status');
        Route::get('lines/{device}/groups', [DeviceController::class, 'groups'])->name('devices.groups');
        Route::post('lines/{device}/link', [DeviceController::class, 'link'])->name('devices.link');
        Route::post('lines/{device}/logout', [DeviceController::class, 'logout'])->name('devices.logout');
    });
});

require __DIR__.'/settings.php';
