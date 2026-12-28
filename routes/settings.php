<?php

use App\Http\Controllers\AlertController;
use App\Http\Controllers\LabelController;
use App\Http\Controllers\Settings\ApiController;
use App\Http\Controllers\Settings\PhotoController;
use App\Http\Controllers\Settings\ProfileController;
use App\Http\Controllers\Settings\SecurityController;
use App\Http\Controllers\Settings\SettingsController;
use App\Http\Controllers\Settings\SystemCheckController;
use App\Http\Controllers\Settings\TeamController;
use App\Http\Controllers\TicketRuleController;
use Illuminate\Auth\Middleware\RequirePassword;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth'])->group(function () {
    Route::get('settings', SettingsController::class)->name('settings');
    // Where these stood before Settings was put together into fewer pages.
    Route::redirect('settings/profile', '/settings/account');
    Route::redirect('settings/appearance', '/settings/account');
    Route::redirect('settings/tokens', '/settings/connections');
    Route::redirect('settings/ai-access', '/settings/connections');
    Route::redirect('settings/alerts', '/settings/system');

    Route::get('settings/account', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::post('settings/account/photo', [PhotoController::class, 'store'])->name('profile.photo.store');
    Route::delete('settings/account/photo', [PhotoController::class, 'destroy'])->name('profile.photo.destroy');
    Route::get('staff-photos/{user}', [PhotoController::class, 'show'])->name('staff.photo');
    Route::patch('settings/account', [ProfileController::class, 'update'])->name('profile.update');
});

Route::middleware(['auth', 'verified'])->group(function () {
    Route::delete('settings/account', [ProfileController::class, 'destroy'])->name('profile.destroy');

    Route::get('settings/security', [SecurityController::class, 'edit'])
        ->middleware(RequirePassword::class)
        ->name('security.edit');

    Route::put('settings/password', [SecurityController::class, 'update'])
        ->middleware('throttle:6,1')
        ->name('user-password.update');

    Route::get('settings/connections', [ApiController::class, 'index'])->name('api-settings.index');
    Route::post('settings/api/tokens', [ApiController::class, 'createToken'])->middleware('throttle:12,1')->name('api-settings.tokens.store');
    Route::delete('settings/api/tokens/{token}', [ApiController::class, 'revokeToken'])->name('api-settings.tokens.destroy');

    // Settings that change Sahut for everyone: owners and admins.
    Route::middleware('can:manage')->group(function () {
        Route::get('settings/labels', [LabelController::class, 'index'])->name('labels.index');
        Route::get('settings/auto-tickets', [TicketRuleController::class, 'index'])->name('ticket-rules.index');
        Route::post('settings/auto-tickets', [TicketRuleController::class, 'store'])->name('ticket-rules.store');
        Route::delete('settings/auto-tickets/blocked/{block}', [TicketRuleController::class, 'unblock'])->name('ticket-rules.unblock');
        Route::patch('settings/auto-tickets/{rule}', [TicketRuleController::class, 'update'])->name('ticket-rules.update');
        Route::delete('settings/auto-tickets/{rule}', [TicketRuleController::class, 'destroy'])->name('ticket-rules.destroy');
        Route::post('settings/auto-tickets/{rule}/test', [TicketRuleController::class, 'test'])->name('ticket-rules.test');
        Route::get('settings/system', SystemCheckController::class)->middleware('throttle:20,1')->name('system.check');
        Route::put('settings/alerts', [AlertController::class, 'update'])->name('alerts.update');
        Route::post('settings/alerts/test', [AlertController::class, 'test'])->middleware('throttle:6,1')->name('alerts.test');
        Route::post('settings/api/mcp-key', [ApiController::class, 'generateKey'])->middleware('throttle:6,1')->name('api-settings.key');
        Route::delete('settings/api/mcp-key', [ApiController::class, 'revokeKey'])->name('api-settings.key.revoke');
        Route::put('settings/api/mcp-send', [ApiController::class, 'updateSend'])->name('api-settings.send');
        Route::get('settings/team', [TeamController::class, 'index'])->name('team.index');
        Route::post('settings/team/invitations', [TeamController::class, 'invite'])->middleware('throttle:20,1')->name('team.invite');
        Route::delete('settings/team/invitations/{invitation}', [TeamController::class, 'cancel'])->name('team.cancel');
        Route::patch('settings/team/{user}', [TeamController::class, 'update'])->name('team.update');
        Route::delete('settings/team/{user}', [TeamController::class, 'destroy'])->name('team.destroy');
    });
});

Route::get('.well-known/passkey-endpoints', function () {
    return response()->json([
        'enroll' => route('security.edit'),
        'manage' => route('security.edit'),
    ]);
})->name('well-known.passkeys');
