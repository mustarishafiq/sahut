<?php

namespace App\Services;

use App\Models\Setting;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

/** Telegram Bot API, used only for alerts when no WhatsApp number can send. */
class Telegram
{
    /** The bot token set in Settings › Alerts, kept encrypted. */
    public const TOKEN = 'alerts.telegram_bot_token';

    /** The token in use: the one saved in Settings, else TELEGRAM_BOT_TOKEN from .env. */
    public static function token(): string
    {
        $saved = Setting::get(self::TOKEN);
        if (filled($saved)) {
            try {
                return Crypt::decryptString($saved);
            } catch (DecryptException) {
                // APP_KEY changed since it was saved: fall back to .env.
            }
        }

        return (string) config('services.telegram.bot_token');
    }

    /** Where the token in use comes from: settings, env, or none. */
    public static function tokenSource(): string
    {
        if (filled(Setting::get(self::TOKEN))) {
            try {
                Crypt::decryptString(Setting::get(self::TOKEN));

                return 'settings';
            } catch (DecryptException) {
            }
        }

        return filled(config('services.telegram.bot_token')) ? 'env' : 'none';
    }

    public static function saveToken(?string $token): void
    {
        Setting::put(self::TOKEN, filled($token) ? Crypt::encryptString(trim($token)) : null);
    }

    public static function ready(): bool
    {
        return self::token() !== '';
    }

    public function configured(?string $chatId): bool
    {
        return self::ready() && filled($chatId);
    }

    /** @throws GatewayException with a message fit to show a person */
    public function send(string $chatId, string $text): void
    {
        $token = self::token();
        if ($token === '') {
            throw new GatewayException(__('No Telegram bot token is set.'));
        }

        try {
            $res = Http::timeout(15)->post("https://api.telegram.org/bot{$token}/sendMessage", [
                'chat_id' => $chatId,
                'text' => $text,
                'disable_web_page_preview' => true,
            ]);
        } catch (ConnectionException) {
            throw new GatewayException(__('Could not reach Telegram.'));
        }

        if (! $res->json('ok')) {
            throw new GatewayException(__('Telegram rejected the message: :message', ['message' => $res->json('description') ?? "status {$res->status()}"]));
        }
    }
}
