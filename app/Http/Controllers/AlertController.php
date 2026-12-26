<?php

namespace App\Http\Controllers;

use App\Models\LineAlert;
use App\Models\Setting;
use App\Services\LineMonitor;
use App\Services\Telegram;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Where line alerts go: the IT WhatsApp number or group, and the Telegram fallback chat. */
class AlertController extends Controller
{
    public static function props(): array
    {
        return [
            'it_whatsapp' => Setting::get(LineMonitor::IT_WHATSAPP),
            'telegram_chat_id' => Setting::get(LineMonitor::TELEGRAM_CHAT),
            'telegram_token' => Telegram::tokenSource(),
            'grace_minutes' => (int) config('services.alerts.grace_minutes', 2),
            'recent' => LineAlert::with('via:id,name')->latest('id')->limit(8)->get()->map->toRow(),
        ];
    }

    /** Settings › Alerts. */
    public function edit(): Response
    {
        return Inertia::render('settings/alerts', ['alerts' => self::props()]);
    }

    /** What the Lines page shows about where alerts go, without the form. */
    public static function summary(): array
    {
        return [
            'it_whatsapp' => Setting::get(LineMonitor::IT_WHATSAPP),
            'telegram' => filled(Setting::get(LineMonitor::TELEGRAM_CHAT)) && Telegram::ready(),
            'grace_minutes' => (int) config('services.alerts.grace_minutes', 2),
        ];
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'it_whatsapp' => ['nullable', 'string', 'max:100', 'regex:/^(\+?[\d\s-]{7,20}|[\w.-]+@(g\.us|s\.whatsapp\.net))$/'],
            'telegram_chat_id' => ['nullable', 'string', 'max:40', 'regex:/^(-?\d+|@[\w]{4,})$/'],
            // Left empty, the saved token stays; remove_telegram_token clears it.
            'telegram_bot_token' => ['nullable', 'string', 'max:100', 'regex:/^\d{5,}:[\w-]{30,}$/'],
            'remove_telegram_token' => ['boolean'],
        ], [
            'it_whatsapp.regex' => 'Enter a number with its country code (e.g. 60123456789) or a group ID ending in @g.us.',
            'telegram_chat_id.regex' => 'Enter a Telegram chat ID (a number, e.g. -1001234567890) or @channel_name.',
            'telegram_bot_token.regex' => 'Enter the token BotFather gave you, e.g. 123456789:AA…',
        ]);

        $wa = trim((string) ($data['it_whatsapp'] ?? ''));
        Setting::put(LineMonitor::IT_WHATSAPP, $wa === '' ? null : (str_contains($wa, '@') ? $wa : preg_replace('/\D+/', '', $wa)));
        Setting::put(LineMonitor::TELEGRAM_CHAT, trim((string) ($data['telegram_chat_id'] ?? '')) ?: null);
        if (filled($data['telegram_bot_token'] ?? null)) {
            Telegram::saveToken($data['telegram_bot_token']);
        } elseif ($request->boolean('remove_telegram_token')) {
            Telegram::saveToken(null);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Alert settings saved.']);

        return back();
    }

    /** Send a test alert the same way a real one goes, and say which channel it took. */
    public function test(Request $request, LineMonitor $monitor): RedirectResponse
    {
        $alert = $monitor->notify('test', "🔔 Sahut test alert from {$request->user()->name}. If you got this, alerts about disconnected lines will reach you here.");

        Inertia::flash('toast', match ($alert->channel) {
            'whatsapp' => ['type' => 'success', 'message' => "Test sent to IT on WhatsApp via {$alert->via?->name}."],
            'telegram' => ['type' => 'success', 'message' => 'Test sent to Telegram (WhatsApp was not available).'],
            default => ['type' => 'error', 'message' => "Test failed: {$alert->error}"],
        });

        return back();
    }
}
