<?php

namespace App\Http\Controllers;

use App\Models\Device;
use App\Services\Email\EmailFetcher;
use App\Services\GatewayException;
use App\Services\WhatsAppCloud;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/**
 * Lines that connect with keys or a password rather than a QR code: official WhatsApp numbers and mailboxes.
 * Nothing is saved until the connection has been tried. Saved secrets are never sent back to the page.
 */
class ConnectedLineController extends Controller
{
    private const GMAIL = ['imap_host' => 'imap.gmail.com', 'imap_port' => 993, 'smtp_host' => 'smtp.gmail.com', 'smtp_port' => 465];

    public function __construct(private WhatsAppCloud $cloud) {}

    public function store(Request $request): RedirectResponse
    {
        $line = $request->validate([
            'channel' => ['required', Rule::in([Device::WHATSAPP_CLOUD, Device::EMAIL])],
            'name' => ['required', 'string', 'max:60'],
            'color' => ['required', Rule::in(Device::COLORS)],
        ]);
        $device = new Device([...$line, 'webhook_secret' => Str::random(40), 'linked_at' => now()]);
        $this->connect($request, $device);

        Inertia::flash('toast', ['type' => 'success', 'message' => __(':name connected.', ['name' => $device->name])]);
        if ($device->isCloud()) {
            Inertia::flash('webhook', $device->id); // the page then shows what to paste at Meta
        }

        return to_route('devices.index');
    }

    public function update(Request $request, Device $device): RedirectResponse
    {
        abort_if($device->isGateway(), 404);
        $this->connect($request, $device);
        Inertia::flash('toast', ['type' => 'success', 'message' => __(':name connected.', ['name' => $device->name])]);

        return back();
    }

    /** Check the details, try them, then save. */
    private function connect(Request $request, Device $device): void
    {
        $saved = $device->config ?? [];
        $provider = $device->isEmail() ? $request->validate(['provider' => ['required', 'in:gmail,imap,microsoft']])['provider'] : null;
        // A saved secret is only good for the kind of connection it was entered for.
        $keep = fn (string $key) => filled($saved[$key] ?? null) && ($saved['provider'] ?? null) === $provider ? 'nullable' : 'required';
        $unique = Rule::unique('devices', 'external_id')->where('channel', $device->channel)->ignore($device->id);

        if ($device->isCloud()) {
            $data = $request->validate([
                'external_id' => ['required', 'regex:/^\d{5,30}$/', $unique],
                'waba_id' => ['required', 'regex:/^\d{5,30}$/'],
                'token' => [$keep('token'), 'string', 'max:2000'],
                'app_secret' => [$keep('app_secret'), 'string', 'max:200'],
            ], ['external_id.unique' => __('This number is already a line.'), 'external_id.regex' => __('This is the long ID made of digits, not the phone number.'), 'waba_id.regex' => __('This is the long ID made of digits.')]);
        } else {
            $request->merge(['external_id' => strtolower(trim((string) $request->input('external_id')))]);
            $server = ['required', 'string', 'max:190', 'regex:/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i'];
            $data = $request->validate([
                'external_id' => ['required', 'email', 'max:190', $unique],
                'sender_name' => ['nullable', 'string', 'max:100'],
                ...($provider === 'microsoft' ? [
                    'tenant_id' => ['required', 'string', 'max:100', 'regex:/^[a-z0-9.-]+$/i'],
                    'client_id' => ['required', 'string', 'max:100'],
                    'client_secret' => [$keep('client_secret'), 'string', 'max:500'],
                ] : ['password' => [$keep('password'), 'string', 'max:500']]),
                ...($provider === 'imap' ? [
                    'username' => ['nullable', 'string', 'max:190'],
                    'imap_host' => $server, 'imap_port' => ['required', 'in:993,143'],
                    'smtp_host' => $server, 'smtp_port' => ['required', 'in:465,587,25,2525'],
                ] : []),
            ], ['external_id.unique' => __('This mailbox is already a line.')]);
            // A saved password must not go to a server someone typed in later.
            if ($provider === 'imap' && blank($data['password'] ?? null)
                && ([$saved['imap_host'] ?? null, $saved['smtp_host'] ?? null] !== [$data['imap_host'], $data['smtp_host']])) {
                throw ValidationException::withMessages(['password' => __('Enter the password again, as the server changed.')]);
            }
            $data['provider'] = $provider;
            $data['username'] = ($data['username'] ?? null) ?: $data['external_id'];
            if ($provider === 'gmail') {
                $data = [...$data, ...self::GMAIL];
                if (filled($data['password'] ?? null)) {
                    $data['password'] = preg_replace('/\s+/', '', $data['password']); // Google shows app passwords in groups of four
                }
            }
        }

        // Left blank when editing, a saved secret stays.
        $secrets = match (true) {
            $device->isCloud() => ['token', 'app_secret'],
            $provider === 'microsoft' => ['client_secret'],
            default => ['password'],
        };
        foreach ($secrets as $secret) {
            if (blank($data[$secret] ?? null)) {
                $data[$secret] = $saved[$secret];
            }
        }
        // Another mailbox is read from now on, not from where the old one was.
        if ($device->isEmail() && ($device->external_id !== $data['external_id'] || ($saved['provider'] ?? null) !== $provider)) {
            $device->sync_state = null;
        }
        $device->external_id = $data['external_id'];
        unset($data['external_id']);
        $device->config = $data;

        try {
            if ($device->isCloud()) {
                $number = $this->cloud->phone($device);
                $this->cloud->subscribe($device);
                $device->fill(['phone' => $number['phone'], 'wa_name' => $number['name']]);
            } else {
                EmailFetcher::mailbox($device)->check($device);
            }
        } catch (GatewayException $e) {
            throw ValidationException::withMessages(['connection' => $e->getMessage()]);
        }
        $device->fill(['status' => 'open', 'last_error' => null, 'checked_at' => now(), 'offline_since' => null])->save();
    }
}
