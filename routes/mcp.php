<?php

use App\Http\Controllers\Mcp\V1\ConversationController;
use App\Http\Controllers\Mcp\V1\LineController;
use App\Http\Controllers\Mcp\V1\OverviewController;
use App\Http\Middleware\AuthenticateMcpClient;
use App\Http\Middleware\LogMcpRequest;
use Illuminate\Support\Facades\Route;

/*
 * The API for the AI gateway and other systems (a self-describing REST catalog).
 * Every route here is documented in App\Mcp\Documentation\McpV1Endpoints; a test keeps the two equal.
 */
Route::prefix('api/mcp/v1')->name('mcp.v1.')->middleware(['api', LogMcpRequest::class, AuthenticateMcpClient::class, 'throttle:mcp'])->group(function () {
    Route::get('catalog', [OverviewController::class, 'catalog'])->name('catalog');
    Route::get('summary', [OverviewController::class, 'summary'])->name('summary');
    Route::get('lines', [LineController::class, 'index'])->name('lines');
    Route::get('lines/{line}/groups', [LineController::class, 'groups'])->name('lines.groups');
    Route::post('lines/{line}/messages', [LineController::class, 'send'])->name('lines.send');
    Route::get('agents', [OverviewController::class, 'agents'])->name('agents');
    Route::get('alerts', [OverviewController::class, 'alerts'])->name('alerts');
    Route::get('messages', [ConversationController::class, 'feed'])->name('messages.feed');
    Route::get('messages/{message}/media', [ConversationController::class, 'media'])->name('messages.media');
    Route::get('conversations', [ConversationController::class, 'index'])->name('conversations.index');
    Route::get('conversations/{conversation}', [ConversationController::class, 'show'])->name('conversations.show');
    Route::patch('conversations/{conversation}', [ConversationController::class, 'update'])->name('conversations.update');
    Route::get('conversations/{conversation}/messages', [ConversationController::class, 'messages'])->name('conversations.messages');
    Route::post('conversations/{conversation}/messages', [ConversationController::class, 'reply'])->name('conversations.reply');
});
