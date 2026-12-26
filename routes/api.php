<?php

use App\Support\McpResponse;
use Illuminate\Support\Facades\Route;

// Up-check for the AI gateway and monitors. Says nothing about lines or chats.
Route::get('health', fn () => McpResponse::ok(['status' => 'ok', 'time' => now()->toIso8601String()]))->name('api.health');
