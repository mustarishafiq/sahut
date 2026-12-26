<?php

namespace App\Services;

use App\Models\Device;
use App\Models\LineAlert;
use App\Models\Setting;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Watches the linked numbers (run every minute by lines:check) and tells the team when one goes off or comes back.
 *
 * An alert goes to the WhatsApp number or group set for alerts through any number that is still online. When none is
 * online, or that send fails, it goes to Telegram instead. A number must stay off for the grace period
 * first: the gateway reconnects on its own after short drops, and those should not page anyone.
 */
class LineMonitor
{
    public const IT_WHATSAPP = 'alerts.it_whatsapp';

    public const TELEGRAM_CHAT = 'alerts.telegram_chat_id';

    private const GATEWAY_DOWN_SINCE = 'alerts.gateway_down_since';

    private const GATEWAY_ALERTED = 'alerts.gateway_alerted';

    public function __construct(private WhatsAppGateway $gateway, private WhatsAppCloud $cloud, private Telegram $telegram) {}

    /** @return array{offline: string[], online: string[], gateway: ?string} what was reported this run */
    public function check(): array
    {
        $report = ['offline' => [], 'online' => [], 'gateway' => null];
        $devices = Device::where('channel', Device::WHATSAPP)->whereNotNull('session_id')->orderBy('id')->get();
        $now = now();

        // Official numbers and mailboxes do not need the gateway: check them even when it is down.
        $this->checkConnected($report, $now);

        $statuses = [];
        try {
            foreach ($devices as $device) {
                $statuses[$device->id] = $this->gateway->session($device->session_id);
            }
        } catch (GatewayException $e) {
            $report['gateway'] = $this->gatewayDown($e->getMessage(), $now);

            return $report;
        }
        $report['gateway'] = $this->gatewayUp();

        $wentOff = collect();
        $cameBack = collect();
        foreach ($devices as $device) {
            $s = $statuses[$device->id];
            $device->status = $s['status'] ?? 'not_linked';
            $device->checked_at = $now;
            if ($me = $s['me'] ?? null) {
                $device->phone = $me['phone'] ?? $device->phone;
                $device->wa_name = $me['name'] ?? $device->wa_name;
            }

            if ($device->status === 'open') {
                if ($device->alerted_at) {
                    $cameBack->push($device);
                }
                $device->offline_since = null;
                $device->alerted_at = null;
            } elseif ($this->watched($device)) {
                $device->offline_since ??= $now;
                if (! $device->alerted_at && $device->offline_since->lte($now->copy()->subMinutes($this->grace()))) {
                    $wentOff->push($device);
                    $device->alerted_at = $now;
                }
            }
            $device->save();
        }

        if ($wentOff->isNotEmpty()) {
            $this->notify('offline', $this->offlineText($wentOff));
            $report['offline'] = [...$report['offline'], ...$wentOff->pluck('name')->all()];
        }
        if ($cameBack->isNotEmpty()) {
            $this->notify('online', $this->onlineText($cameBack));
            $report['online'] = [...$report['online'], ...$cameBack->pluck('name')->all()];
        }

        return $report;
    }

    /** Official numbers are asked at Meta every ten minutes (each minute while off); email:fetch keeps the state of mailboxes. */
    private function checkConnected(array &$report, CarbonInterface $now): void
    {
        $wentOff = collect();
        $cameBack = collect();
        foreach (Device::where('channel', '!=', Device::WHATSAPP)->orderBy('id')->get() as $device) {
            if ($device->isCloud() && ($device->status !== 'open' || ! $device->checked_at || $device->checked_at->lte($now->copy()->subMinutes(10)))) {
                try {
                    $this->cloud->phone($device);
                    $device->fill(['status' => 'open', 'last_error' => null]);
                } catch (GatewayException $e) {
                    $device->fill(['status' => 'error', 'last_error' => mb_strimwidth($e->getMessage(), 0, 480, '…')]);
                }
                $device->checked_at = $now;
            }
            if ($device->status === 'open') {
                if ($device->alerted_at) {
                    $cameBack->push($device);
                }
                $device->fill(['offline_since' => null, 'alerted_at' => null]);
            } else {
                $device->offline_since ??= $now;
                if (! $device->alerted_at && $device->offline_since->lte($now->copy()->subMinutes($this->grace()))) {
                    $wentOff->push($device);
                    $device->alerted_at = $now;
                }
            }
            $device->save();
        }

        if ($wentOff->isNotEmpty()) {
            $this->notify('offline', implode("\n", [
                $wentOff->count() > 1 ? __('⚠️ Sahut: :count lines disconnected', ['count' => $wentOff->count()]) : __('⚠️ Sahut: line disconnected'),
                ...$wentOff->map(fn (Device $d) => "• {$d->name} ({$this->label($d)}): {$d->last_error}"),
                __('New messages do not reach the Inbox. Check the connection:').' '.rtrim(config('app.url'), '/').'/settings/lines',
            ]));
            $report['offline'] = $wentOff->pluck('name')->all();
        }
        if ($cameBack->isNotEmpty()) {
            $this->notify('online', implode("\n", [__('✅ Sahut: line reconnected'), ...$cameBack->map(fn (Device $d) => "• {$d->name} ({$this->label($d)})")]));
            $report['online'] = $cameBack->pluck('name')->all();
        }
    }

    private function label(Device $device): string
    {
        return $device->isEmail() ? (string) $device->external_id : $this->phone($device->phone);
    }

    /**
     * Send one alert: WhatsApp through an online number first, Telegram when that is not possible.
     */
    public function notify(string $kind, string $text): LineAlert
    {
        $target = Setting::get(self::IT_WHATSAPP);
        $via = $kind === 'gateway_down' ? null : Device::where('channel', Device::WHATSAPP)->where('status', 'open')->orderBy('id')->first();
        $errors = [];

        if ($target && $via) {
            try {
                $this->gateway->sendText($via->session_id, $target, $text);

                return LineAlert::create(['kind' => $kind, 'message' => $text, 'channel' => 'whatsapp', 'via_device_id' => $via->id]);
            } catch (GatewayException $e) {
                $errors[] = "WhatsApp: {$e->getMessage()}";
            }
        } elseif (! $target) {
            $errors[] = __('No WhatsApp number is set for alerts.');
        } else {
            $errors[] = __('No line is online to send the WhatsApp alert.');
        }

        $chat = Setting::get(self::TELEGRAM_CHAT);
        if ($this->telegram->configured($chat)) {
            try {
                $this->telegram->send($chat, $text);

                return LineAlert::create(['kind' => $kind, 'message' => $text, 'channel' => 'telegram', 'error' => implode(' ', $errors) ?: null]);
            } catch (GatewayException $e) {
                $errors[] = "Telegram: {$e->getMessage()}";
            }
        } else {
            $errors[] = __('Telegram is not set up.');
        }

        report(new \RuntimeException("Line alert could not be sent: {$text}"));

        return LineAlert::create(['kind' => $kind, 'message' => $text, 'channel' => 'none', 'error' => implode(' ', $errors)]);
    }

    /** Only numbers that were linked at some point; one that was never scanned is not "down". */
    private function watched(Device $device): bool
    {
        return $device->phone !== null;
    }

    private function grace(): int
    {
        return (int) config('services.alerts.grace_minutes', 2);
    }

    private function gatewayDown(string $error, CarbonInterface $now): ?string
    {
        $since = Setting::get(self::GATEWAY_DOWN_SINCE);
        if (! $since) {
            Setting::put(self::GATEWAY_DOWN_SINCE, $now->toIso8601String());

            return null;
        }
        if (Setting::get(self::GATEWAY_ALERTED) || Carbon::parse($since)->gt($now->copy()->subMinutes($this->grace()))) {
            return null;
        }

        Setting::put(self::GATEWAY_ALERTED, '1');
        Device::where('channel', Device::WHATSAPP)->whereNotNull('phone')->where('status', 'open')->update(['status' => 'stopped']);
        $this->notify('gateway_down', implode("\n", [
            __('🚨 Sahut: WhatsApp Gateway unreachable since :time.', ['time' => Carbon::parse($since)->timezone(config('services.alerts.timezone'))->format('H:i')]),
            __('No line linked by QR code can send or receive messages.'),
            $error,
        ]));

        return 'down';
    }

    private function gatewayUp(): ?string
    {
        $wasAlerted = Setting::get(self::GATEWAY_ALERTED);
        Setting::put(self::GATEWAY_DOWN_SINCE, null);
        Setting::put(self::GATEWAY_ALERTED, null);
        if (! $wasAlerted) {
            return null;
        }

        $this->notify('gateway_up', __('✅ Sahut: WhatsApp Gateway is back up.'));

        return 'up';
    }

    /** @param  Collection<int, Device>  $devices */
    private function offlineText(Collection $devices): string
    {
        $labels = ['not_linked' => __('unlinked'), 'logged_out' => __('unlinked from the phone'), 'qr' => __('needs a new QR scan'), 'reconnecting' => __('could not reconnect'), 'connecting' => __('could not connect'), 'stopped' => __('stopped')];
        $lines = $devices->map(fn (Device $d) => "• {$d->name} ({$this->phone($d->phone)}): ".($labels[$d->status] ?? $d->status).', '.__('since').' '.$d->offline_since->timezone(config('services.alerts.timezone'))->format('H:i'));

        return implode("\n", [
            $devices->count() > 1 ? __('⚠️ Sahut: :count lines disconnected', ['count' => $devices->count()]) : __('⚠️ Sahut: line disconnected'),
            ...$lines,
            __('Messages to these numbers will not reach the Inbox. Scan the QR again:').' '.rtrim(config('app.url'), '/').'/settings/lines',
        ]);
    }

    /** @param  Collection<int, Device>  $devices */
    private function onlineText(Collection $devices): string
    {
        return implode("\n", [
            __('✅ Sahut: line reconnected'),
            ...$devices->map(fn (Device $d) => "• {$d->name} ({$this->phone($d->phone)})"),
        ]);
    }

    private function phone(?string $phone): string
    {
        return $phone && preg_match('/^60(1\d)(\d{3,4})(\d{4})$/', $phone, $m) ? "+60 {$m[1]}-{$m[2]} {$m[3]}" : ($phone ? "+{$phone}" : 'no number');
    }
}
