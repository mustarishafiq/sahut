<?php

namespace App\Services;

use App\Http\Middleware\AuthenticateMcpClient;
use App\Models\Device;
use App\Models\Message;
use App\Models\Setting;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Settings › System check: what this server still needs for Sahut to work, each with how to fix it.
 * Statuses: ok, warn (works, but something is missing or risky), fail (something is broken), off (optional, not set up).
 */
class SystemCheck
{
    /** When the scheduler last ran lines:check (written by the command itself). */
    public const SCHEDULER_RAN = 'system.scheduler_ran_at';

    public function __construct(private WhatsAppGateway $gateway) {}

    /** @return list<array{title: string, items: list<array{label: string, status: string, detail: string, fix: ?string}>}> */
    public function run(?string $requestUrl = null): array
    {
        return [
            ['title' => 'PHP on this server', 'items' => [...$this->functions(), ...$this->extensions(), ...$this->limits()]],
            ['title' => 'Files and folders', 'items' => $this->folders()],
            ['title' => 'App settings', 'items' => $this->app($requestUrl)],
            ['title' => 'WhatsApp and email', 'items' => [...$this->whatsapp(), $this->scheduler()]],
            ['title' => 'Alerts and AI access', 'items' => $this->extras()],
        ];
    }

    private function functions(): array
    {
        $needed = [
            'proc_open' => ['fail', 'The scheduler starts its tasks with it, so line alerts stop without it.'],
        ];
        $items = [];
        foreach ($needed as $fn => [$bad, $why]) {
            $items[] = function_exists($fn)
                ? $this->item("PHP function {$fn}", 'ok', 'Enabled.')
                : $this->item("PHP function {$fn}", $bad, "Disabled. {$why}", "Remove `{$fn}` from `disable_functions` in php.ini (or the host's PHP settings), then restart PHP.");
        }

        return $items;
    }

    private function extensions(): array
    {
        $needed = [
            'fileinfo' => 'Tells the type of files people send.',
            'mbstring' => 'Handles text in every language.',
            'openssl' => 'Encrypts sessions and signs requests.',
            'curl' => 'Talks to the WhatsApp Gateway and Telegram.',
        ];
        $missing = array_keys(array_filter($needed, fn ($why, $ext) => ! extension_loaded($ext), ARRAY_FILTER_USE_BOTH));

        if ($missing === []) {
            return [$this->item('PHP extensions', 'ok', 'fileinfo, mbstring, openssl and curl are on.')];
        }

        return [$this->item(
            'PHP extensions',
            'fail',
            'Missing: '.implode(', ', $missing).'. '.implode(' ', array_map(fn ($e) => $needed[$e], $missing)),
            'Turn on '.implode(', ', array_map(fn ($e) => "`{$e}`", $missing)).' in the host\'s PHP extensions (or `extension=` in php.ini), then restart PHP.',
        )];
    }

    /** Incoming files arrive as base64 inside JSON, a third bigger than the file; PHP must take the largest the gateway sends. */
    private function limits(): array
    {
        $maxMb = max(1, (int) config('services.wa_gateway.max_media_mb', 16));
        $postNeed = (int) ceil($maxMb * 4 / 3) + 2;
        $memNeed = max(128, $maxMb * 8);

        $post = $this->bytes((string) ini_get('post_max_size'));
        $upload = $this->bytes((string) ini_get('upload_max_filesize'));
        $memory = $this->bytes((string) ini_get('memory_limit'));

        return [
            $post <= 0 || $post >= $postNeed * 1048576
                ? $this->item('Largest request (post_max_size)', 'ok', ini_get('post_max_size').', enough for a '.$maxMb.' MB file from WhatsApp.')
                : $this->item('Largest request (post_max_size)', 'fail', ini_get('post_max_size').': files from WhatsApp near '.$maxMb.' MB will be lost.', "Set `post_max_size = {$postNeed}M` or more in php.ini, then restart PHP."),
            $upload >= 16 * 1048576
                ? $this->item('Largest upload (upload_max_filesize)', 'ok', ini_get('upload_max_filesize').', enough for the 16 MB staff can attach.')
                : $this->item('Largest upload (upload_max_filesize)', 'warn', ini_get('upload_max_filesize').': staff cannot attach files up to the 16 MB Sahut allows.', 'Set `upload_max_filesize = 16M` in php.ini, then restart PHP.'),
            $memory < 0 || $memory >= $memNeed * 1048576
                ? $this->item('Memory per request (memory_limit)', 'ok', ini_get('memory_limit').'.')
                : $this->item('Memory per request (memory_limit)', 'warn', ini_get('memory_limit').': large files from WhatsApp may fail to save.', "Set `memory_limit = {$memNeed}M` or more in php.ini, then restart PHP."),
        ];
    }

    private function folders(): array
    {
        // Write and read back a real file where incoming files go: this is what fails when the folder belongs to another user.
        $disk = Storage::disk('local');
        $probe = 'media/.system-check';
        $sent = null;
        try {
            $media = $disk->put($probe, 'ok') && $disk->get($probe) === 'ok';
            if ($media) {
                $sent = $this->send($probe);
            }
            $disk->delete($probe);
        } catch (Throwable) {
            $media = false;
        }

        $items = [$media
            ? $this->item('Files from chats', 'ok', 'storage/app/private/media can be written and read.')
            : $this->item('Files from chats', 'fail', 'storage/app/private/media cannot be written or read, so pictures and files from WhatsApp are lost.', 'Make `storage` writable by the web server user: `chown -R <web user> storage` and `chmod -R ug+rwX storage`.')];

        if ($media) {
            $items[] = $sent === null
                ? $this->item('Showing files to staff', 'ok', 'A test file was sent back whole, as pictures in chats are.')
                : $this->item('Showing files to staff', 'fail', "Sending a test file failed: {$sent}. Pictures and files in chats will not open.", 'Look for this error in `storage/logs/laravel.log`; a PHP function named in it is usually listed in `disable_functions` in php.ini.');
        }

        foreach (['storage/logs' => 'Error log', 'storage/framework/cache' => 'Cache', 'storage/framework/sessions' => 'Sign-in sessions', 'bootstrap/cache' => 'Boot cache'] as $dir => $label) {
            $items[] = is_dir(base_path($dir)) && is_writable(base_path($dir))
                ? $this->item("{$label} ({$dir})", 'ok', 'Writable.')
                : $this->item("{$label} ({$dir})", 'fail', 'Not writable.', "Make it writable by the web server user: `chmod -R ug+rwX {$dir}`.");
        }

        return $items;
    }

    /** Send a stored file exactly as a picture in a chat is sent; null when it arrived whole, else what went wrong. */
    private function send(string $path): ?string
    {
        $level = ob_get_level();
        ob_start();
        try {
            (new Message(['media_path' => $path, 'media_mime' => 'text/plain']))->fileResponse()->sendContent();
            $out = ob_get_clean();

            return $out === 'ok' ? null : 'the file came back changed';
        } catch (Throwable $e) {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }

            return $e->getMessage();
        }
    }

    private function app(?string $requestUrl): array
    {
        $items = [];
        $production = app()->isProduction();

        $items[] = config('app.debug') && $production
            ? $this->item('Debug mode', 'fail', 'On while APP_ENV is production: error pages show code and settings to anyone.', 'Set `APP_DEBUG=false` in .env, then run `php artisan config:cache`.')
            : $this->item('Debug mode', 'ok', config('app.debug') ? 'On (fine outside production).' : 'Off.');

        $appUrl = rtrim((string) config('app.url'), '/');
        $webhookBase = rtrim((string) (config('services.wa_gateway.webhook_base') ?: $appUrl), '/');
        $here = $requestUrl ? rtrim($requestUrl, '/') : null;

        $items[] = $here && parse_url($here, PHP_URL_HOST) !== parse_url($appUrl, PHP_URL_HOST)
            ? $this->item('App address (APP_URL)', 'warn', "{$appUrl}, but you opened {$here}. Links in alerts point to APP_URL.", "Set `APP_URL={$here}` in .env, then run `php artisan config:cache`.")
            : $this->item('App address (APP_URL)', 'ok', $appUrl.'.');

        $local = in_array(parse_url($webhookBase, PHP_URL_HOST), ['localhost', '127.0.0.1'], true);
        $items[] = $local && $production
            ? $this->item('Address the gateway sends messages to', 'warn', "{$webhookBase}: a gateway on another machine cannot reach it.", 'Set `WA_GATEWAY_WEBHOOK_BASE` (or APP_URL) to an address the gateway can reach, then link each line again from the Lines page.')
            : $this->item('Address the gateway sends messages to', 'ok', $webhookBase.'/webhooks/gateway/…');

        $items[] = filled(config('legal.email'))
            ? $this->item('Privacy contact', 'ok', config('legal.email').', shown on the public privacy and data deletion pages.')
            : $this->item('Privacy contact', 'warn', 'Not set: the public privacy and data deletion pages only tell people to reply in the chat.', 'Set `LEGAL_EMAIL` in .env to an address someone reads, then run `php artisan config:cache`.');

        return $items;
    }

    private function whatsapp(): array
    {
        try {
            $health = $this->gateway->health();
            $gateway = $this->item('WhatsApp Gateway', 'ok', 'Running at '.config('services.wa_gateway.url').', token accepted.');
        } catch (GatewayException $e) {
            $health = null;
            $gateway = $this->item('WhatsApp Gateway', 'fail', $e->getMessage(), 'Start it (`npm start` in whatsapp-gateway) and make `WA_GATEWAY_URL` and `WA_GATEWAY_TOKEN` in .env match the gateway.');
        }

        $lines = Device::where('channel', Device::WHATSAPP)->whereNotNull('phone')->get(['status']);
        $connected = $lines->where('status', 'open')->count();
        $linesItem = match (true) {
            $lines->isEmpty() => $this->item('Lines', 'off', 'No line has been linked yet.', 'Add a line on the Lines page and scan its QR code.'),
            $health === null => $this->item('Lines', 'warn', 'Unknown while the gateway is not reachable.'),
            $connected === $lines->count() => $this->item('Lines', 'ok', "All {$connected} connected."),
            default => $this->item('Lines', 'warn', "{$connected} of {$lines->count()} connected.", 'Scan the QR code again on the Lines page for each disconnected line.'),
        };

        $ffmpeg = VoiceNote::ffmpeg();
        $voice = $ffmpeg
            ? $this->item('Voice notes (ffmpeg)', 'ok', "Found at {$ffmpeg}.")
            : $this->item('Voice notes (ffmpeg)', 'warn', 'Not found: voice notes recorded in Chrome, Edge or Safari go out as audio files, which some phones cannot play.', 'Install ffmpeg on the server (`apt install ffmpeg`), or set `FFMPEG_PATH` in .env to where it is.');

        return [$gateway, $linesItem, ...$this->connected(), $voice];
    }

    /** Official WhatsApp numbers and mailboxes, once there are any. */
    private function connected(): array
    {
        $items = [];
        $all = Device::where('channel', '!=', Device::WHATSAPP)->orderBy('id')->get();

        if ($all->contains(fn (Device $d) => $d->isCloud())) {
            $url = rtrim((string) config('app.url'), '/');
            $host = (string) parse_url($url, PHP_URL_HOST);
            $public = str_starts_with($url, 'https://') && ! preg_match('/(^localhost$|^127\.|\.test$|\.local$|\.localhost$)/', $host);
            $items[] = $public
                ? $this->item('Address Meta sends messages to', 'ok', "{$url}/webhooks/whatsapp.")
                : $this->item('Address Meta sends messages to', 'fail', "{$url} cannot be reached by Meta, so official WhatsApp lines receive nothing.", 'Set `APP_URL` to the public https address of Sahut, then save the callback URL shown on the Lines page in the Meta app.');
        }
        foreach ($all as $d) {
            $label = $d->isEmail() ? "Mailbox {$d->name}" : "Official WhatsApp {$d->name}";
            $stale = $d->isEmail() && (! $d->checked_at || $d->checked_at->lt(now()->subMinutes(10)));
            $items[] = match (true) {
                $d->status !== 'open' => $this->item($label, 'fail', (string) ($d->last_error ?: 'Not connected.'), 'Open the line on the Lines page and check its connection.'),
                $stale => $this->item($label, 'warn', 'Not read in the last 10 minutes.', 'Check that the scheduler runs; it reads email every minute.'),
                default => $this->item($label, 'ok', 'Connected.'),
            };
        }

        return $items;
    }

    private function scheduler(): array
    {
        $ran = Setting::get(self::SCHEDULER_RAN);
        $fix = 'Add this cron job on the server: `* * * * * cd '.base_path().' && php artisan schedule:run >> /dev/null 2>&1`';

        if (! $ran) {
            return $this->item('Scheduler', 'fail', 'Has never run, so disconnected lines are not reported.', $fix);
        }

        $at = Carbon::parse($ran);

        return $at->gt(now()->subMinutes(3))
            ? $this->item('Scheduler', 'ok', 'Last ran '.$at->diffForHumans().'.')
            : $this->item('Scheduler', 'fail', 'Last ran '.$at->diffForHumans().', so disconnected lines are not reported.', $fix);
    }

    private function extras(): array
    {
        $it = Setting::get(LineMonitor::IT_WHATSAPP);
        $telegram = Telegram::ready() && filled(Setting::get(LineMonitor::TELEGRAM_CHAT));

        return [
            $it
                ? $this->item('Alerts to WhatsApp IT', 'ok', 'Sent to '.$it.'.')
                : $this->item('Alerts to WhatsApp IT', 'warn', 'Not set: nobody is told when a line disconnects.', 'Enter the IT number or group in Settings › Alerts.'),
            $telegram
                ? $this->item('Telegram fallback', 'ok', 'Used when no line is connected.')
                : $this->item('Telegram fallback', 'warn', 'Not set: if every line or the gateway is down, no alert goes out.', 'Enter a bot token and a chat ID in Settings › Alerts.'),
            Setting::get(AuthenticateMcpClient::KEY_HASH)
                ? $this->item('AI access key', 'ok', Setting::get(AuthenticateMcpClient::ALLOW_AI_SEND) === '1' ? 'Set; AI can reply.' : 'Set; AI cannot reply.')
                : $this->item('AI access key', 'off', 'Not set (optional).', 'Create a key in Settings › AI access if the AI gateway should read the chats.'),
        ];
    }

    private function item(string $label, string $status, string $detail, ?string $fix = null): array
    {
        return ['label' => $label, 'status' => $status, 'detail' => $detail, 'fix' => $status === 'ok' ? null : $fix];
    }

    /** php.ini sizes ("256M", "1G", "-1") in bytes; -1 stays -1 (no limit). */
    private function bytes(string $value): int
    {
        $value = trim($value);
        if ($value === '' || $value === '-1') {
            return -1;
        }
        $n = (int) $value;

        return match (strtolower(substr($value, -1))) {
            'g' => $n * 1073741824,
            'm' => $n * 1048576,
            'k' => $n * 1024,
            default => $n,
        };
    }
}
