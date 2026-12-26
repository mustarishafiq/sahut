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
            ['title' => __('PHP on this server'), 'items' => [...$this->functions(), ...$this->extensions(), ...$this->limits()]],
            ['title' => __('Files and folders'), 'items' => $this->folders()],
            ['title' => __('App settings'), 'items' => $this->app($requestUrl)],
            ['title' => __('WhatsApp and email'), 'items' => [...$this->whatsapp(), $this->scheduler()]],
            ['title' => __('Alerts and AI access'), 'items' => $this->extras()],
        ];
    }

    private function functions(): array
    {
        $needed = [
            'proc_open' => ['fail', __('The scheduler starts its tasks with it, so line alerts stop without it.')],
        ];
        $items = [];
        foreach ($needed as $fn => [$bad, $why]) {
            $items[] = function_exists($fn)
                ? $this->item(__('PHP function :fn', ['fn' => $fn]), 'ok', __('Enabled.'))
                : $this->item(__('PHP function :fn', ['fn' => $fn]), $bad, __('Disabled.').' '.$why, __('Remove `:fn` from `disable_functions` in php.ini (or the host\'s PHP settings), then restart PHP.', ['fn' => $fn]));
        }

        return $items;
    }

    private function extensions(): array
    {
        $needed = [
            'fileinfo' => __('Tells the type of files people send.'),
            'mbstring' => __('Handles text in every language.'),
            'openssl' => __('Encrypts sessions and signs requests.'),
            'curl' => __('Talks to the WhatsApp Gateway and Telegram.'),
        ];
        $missing = array_keys(array_filter($needed, fn ($why, $ext) => ! extension_loaded($ext), ARRAY_FILTER_USE_BOTH));

        if ($missing === []) {
            return [$this->item(__('PHP extensions'), 'ok', __('fileinfo, mbstring, openssl and curl are on.'))];
        }

        return [$this->item(
            __('PHP extensions'),
            'fail',
            __('Missing: :names.', ['names' => implode(', ', $missing)]).' '.implode(' ', array_map(fn ($e) => $needed[$e], $missing)),
            __('Turn on :names in the host\'s PHP extensions (or `extension=` in php.ini), then restart PHP.', ['names' => implode(', ', array_map(fn ($e) => "`{$e}`", $missing))]),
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
                ? $this->item(__('Largest request (post_max_size)'), 'ok', __(':size, enough for a :max MB file from WhatsApp.', ['size' => ini_get('post_max_size'), 'max' => $maxMb]))
                : $this->item(__('Largest request (post_max_size)'), 'fail', __(':size: files from WhatsApp near :max MB will be lost.', ['size' => ini_get('post_max_size'), 'max' => $maxMb]), __('Set `:setting` or more in php.ini, then restart PHP.', ['setting' => "post_max_size = {$postNeed}M"])),
            $upload >= 16 * 1048576
                ? $this->item(__('Largest upload (upload_max_filesize)'), 'ok', __(':size, enough for the 16 MB staff can attach.', ['size' => ini_get('upload_max_filesize')]))
                : $this->item(__('Largest upload (upload_max_filesize)'), 'warn', __(':size: staff cannot attach files up to the 16 MB Sahut allows.', ['size' => ini_get('upload_max_filesize')]), __('Set `:setting` or more in php.ini, then restart PHP.', ['setting' => 'upload_max_filesize = 16M'])),
            $memory < 0 || $memory >= $memNeed * 1048576
                ? $this->item(__('Memory per request (memory_limit)'), 'ok', ini_get('memory_limit').'.')
                : $this->item(__('Memory per request (memory_limit)'), 'warn', __(':size: large files from WhatsApp may fail to save.', ['size' => ini_get('memory_limit')]), __('Set `:setting` or more in php.ini, then restart PHP.', ['setting' => "memory_limit = {$memNeed}M"])),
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
            ? $this->item(__('Files from chats'), 'ok', __('storage/app/private/media can be written and read.'))
            : $this->item(__('Files from chats'), 'fail', __('storage/app/private/media cannot be written or read, so pictures and files from WhatsApp are lost.'), __('Make `storage` writable by the web server user: `chown -R <web user> storage` and `chmod -R ug+rwX storage`.'))];

        if ($media) {
            $items[] = $sent === null
                ? $this->item(__('Showing files to staff'), 'ok', __('A test file was sent back whole, as pictures in chats are.'))
                : $this->item(__('Showing files to staff'), 'fail', __('Sending a test file failed: :sent. Pictures and files in chats will not open.', ['sent' => $sent]), __('Look for this error in `storage/logs/laravel.log`; a PHP function named in it is usually listed in `disable_functions` in php.ini.'));
        }

        foreach (['storage/logs' => 'Error log', 'storage/framework/cache' => 'Cache', 'storage/framework/sessions' => 'Sign-in sessions', 'bootstrap/cache' => 'Boot cache'] as $dir => $label) {
            $items[] = is_dir(base_path($dir)) && is_writable(base_path($dir))
                ? $this->item(__($label)." ({$dir})", 'ok', __('Writable.'))
                : $this->item(__($label)." ({$dir})", 'fail', __('Not writable.'), __('Make it writable by the web server user: `chmod -R ug+rwX :dir`.', ['dir' => $dir]));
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
            ? $this->item(__('Debug mode'), 'fail', __('On while APP_ENV is production: error pages show code and settings to anyone.'), __('Set `APP_DEBUG=false` in .env, then run `php artisan config:cache`.'))
            : $this->item(__('Debug mode'), 'ok', config('app.debug') ? __('On (fine outside production).') : __('Off.'));

        $appUrl = rtrim((string) config('app.url'), '/');
        $webhookBase = rtrim((string) (config('services.wa_gateway.webhook_base') ?: $appUrl), '/');
        $here = $requestUrl ? rtrim($requestUrl, '/') : null;

        $items[] = $here && parse_url($here, PHP_URL_HOST) !== parse_url($appUrl, PHP_URL_HOST)
            ? $this->item(__('App address (APP_URL)'), 'warn', __(':appUrl, but you opened :here. Links in alerts point to APP_URL.', ['appUrl' => $appUrl, 'here' => $here]), __('Set `APP_URL=:here` in .env, then run `php artisan config:cache`.', ['here' => $here]))
            : $this->item(__('App address (APP_URL)'), 'ok', $appUrl.'.');

        $local = in_array(parse_url($webhookBase, PHP_URL_HOST), ['localhost', '127.0.0.1'], true);
        $items[] = $local && $production
            ? $this->item(__('Address the gateway sends messages to'), 'warn', __(':webhookBase: a gateway on another machine cannot reach it.', ['webhookBase' => $webhookBase]), __('Set `WA_GATEWAY_WEBHOOK_BASE` (or APP_URL) to an address the gateway can reach, then link each line again in Settings › Lines.'))
            : $this->item(__('Address the gateway sends messages to'), 'ok', $webhookBase.'/webhooks/gateway/…');

        $items[] = filled(config('legal.email'))
            ? $this->item(__('Privacy contact'), 'ok', __(':email, shown on the public privacy and data deletion pages.', ['email' => config('legal.email')]))
            : $this->item(__('Privacy contact'), 'warn', __('Not set: the public privacy and data deletion pages only tell people to reply in the chat.'), __('Set `LEGAL_EMAIL` in .env to an address someone reads, then run `php artisan config:cache`.'));

        return $items;
    }

    private function whatsapp(): array
    {
        try {
            $health = $this->gateway->health();
            $gateway = $this->item(__('WhatsApp Gateway'), 'ok', __('Running at :url, token accepted.', ['url' => config('services.wa_gateway.url')]));
        } catch (GatewayException $e) {
            $health = null;
            $gateway = $this->item(__('WhatsApp Gateway'), 'fail', $e->getMessage(), __('Start it (`npm start` in whatsapp-gateway) and make `WA_GATEWAY_URL` and `WA_GATEWAY_TOKEN` in .env match the gateway.'));
        }

        $lines = Device::where('channel', Device::WHATSAPP)->whereNotNull('phone')->get(['status']);
        $connected = $lines->where('status', 'open')->count();
        $linesItem = match (true) {
            $lines->isEmpty() => $this->item(__('Lines'), 'off', __('No line has been linked yet.'), __('Add a line in Settings › Lines and scan its QR code.')),
            $health === null => $this->item(__('Lines'), 'warn', __('Unknown while the gateway is not reachable.')),
            $connected === $lines->count() => $this->item(__('Lines'), 'ok', __('All :connected connected.', ['connected' => $connected])),
            default => $this->item(__('Lines'), 'warn', __(':connected of :count connected.', ['connected' => $connected, 'count' => $lines->count()]), __('Scan the QR code again in Settings › Lines for each disconnected line.')),
        };

        $ffmpeg = VoiceNote::ffmpeg();
        $voice = $ffmpeg
            ? $this->item(__('Voice notes (ffmpeg)'), 'ok', __('Found at :ffmpeg.', ['ffmpeg' => $ffmpeg]))
            : $this->item(__('Voice notes (ffmpeg)'), 'warn', __('Not found: voice notes recorded in Chrome, Edge or Safari go out as audio files, which some phones cannot play.'), __('Install ffmpeg on the server (`apt install ffmpeg`), or set `FFMPEG_PATH` in .env to where it is.'));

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
                ? $this->item(__('Address Meta sends messages to'), 'ok', "{$url}/webhooks/whatsapp.")
                : $this->item(__('Address Meta sends messages to'), 'fail', __(':url cannot be reached by Meta, so official WhatsApp lines receive nothing.', ['url' => $url]), __('Set `APP_URL` to the public https address of Sahut, then save the callback URL shown in Settings › Lines in the Meta app.'));
        }
        foreach ($all as $d) {
            $label = $d->isEmail() ? __('Mailbox :name', ['name' => $d->name]) : __('Official WhatsApp :name', ['name' => $d->name]);
            $stale = $d->isEmail() && (! $d->checked_at || $d->checked_at->lt(now()->subMinutes(10)));
            $items[] = match (true) {
                $d->status !== 'open' => $this->item($label, 'fail', __($d->last_error ?: 'Not connected.'), __('Open the line in Settings › Lines and check its connection.')),
                $stale => $this->item($label, 'warn', __('Not read in the last 10 minutes.'), __('Check that the scheduler runs; it reads email every minute.')),
                default => $this->item($label, 'ok', __('Connected.')),
            };
        }

        return $items;
    }

    private function scheduler(): array
    {
        $ran = Setting::get(self::SCHEDULER_RAN);
        $fix = __('Add this cron job on the server:').' `* * * * * cd '.base_path().' && php artisan schedule:run >> /dev/null 2>&1`';

        if (! $ran) {
            return $this->item(__('Scheduler'), 'fail', __('Has never run, so disconnected lines are not reported.'), $fix);
        }

        $at = Carbon::parse($ran);

        return $at->gt(now()->subMinutes(3))
            ? $this->item(__('Scheduler'), 'ok', __('Last ran :ago.', ['ago' => $at->diffForHumans()]))
            : $this->item(__('Scheduler'), 'fail', __('Last ran :ago, so disconnected lines are not reported.', ['ago' => $at->diffForHumans()]), $fix);
    }

    private function extras(): array
    {
        $it = Setting::get(LineMonitor::IT_WHATSAPP);
        $telegram = Telegram::ready() && filled(Setting::get(LineMonitor::TELEGRAM_CHAT));

        return [
            $it
                ? $this->item(__('Alerts on WhatsApp'), 'ok', __('Sent to :to.', ['to' => $it]))
                : $this->item(__('Alerts on WhatsApp'), 'warn', __('Not set: nobody is told when a line disconnects.'), __('Enter a number or group in Settings › System.')),
            $telegram
                ? $this->item(__('Telegram fallback'), 'ok', __('Used when no line is connected.'))
                : $this->item(__('Telegram fallback'), 'warn', __('Not set: if every line or the gateway is down, no alert goes out.'), __('Enter a bot token and a chat ID in Settings › System.')),
            Setting::get(AuthenticateMcpClient::KEY_HASH)
                ? $this->item(__('AI access key'), 'ok', Setting::get(AuthenticateMcpClient::ALLOW_AI_SEND) === '1' ? __('Set; AI can reply.') : __('Set; AI cannot reply.'))
                : $this->item(__('AI access key'), 'off', __('Not set (optional).'), __('Create a key in Settings › Connections if the AI gateway should read the chats.')),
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
