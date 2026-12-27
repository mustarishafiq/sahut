<?php

namespace App\Http\Controllers;

use App\Models\Device;
use App\Models\TicketRule;
use App\Services\Demo;
use App\Services\GatewayException;
use App\Services\Mcp\ChatService;
use App\Services\WhatsAppGateway;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Linked numbers ("lines"): add, pair by QR, rename, unlink. */
class DeviceController extends Controller
{
    public function __construct(private WhatsAppGateway $gateway) {}

    public function index(Request $request): Response
    {
        $gatewayError = null;
        $devices = Device::query()
            ->with('ticketRule:id,name,enabled')
            ->withCount(['conversations as open_count' => fn ($q) => $q->where('status', 'open')])
            ->withMax('messages', 'sent_at')
            ->orderBy('id')
            ->get();
        $activity = $this->activity();

        foreach ($devices as $device) {
            if ($gatewayError || ! $device->isGateway() || Demo::on()) {
                continue;
            }
            try {
                $this->sync($device, $this->gateway->session($device->session_id));
            } catch (GatewayException $e) {
                $gatewayError = $e->getMessage();
            }
        }

        $manager = $request->user()->isManager();

        return Inertia::render('settings/lines', [
            'devices' => $devices->map(fn (Device $d) => [
                ...$d->toCard(),
                'connection' => $manager ? $this->connection($d) : null,
                'open_count' => $d->open_count,
                'last_message_at' => $d->messages_max_sent_at ? Carbon::parse($d->messages_max_sent_at)->toIso8601String() : null,
                'activity' => $activity[$d->id] ?? [],
            ]),
            'colors' => Device::COLORS,
            'ticketRules' => TicketRule::orderBy('name')->get(['id', 'name', 'enabled']),
            'gatewayError' => $gatewayError,
            // What Meta asks for in the app's webhook settings; the same for every official line.
            'webhook' => $manager && $devices->contains(fn (Device $d) => $d->isCloud())
                ? ['url' => rtrim(config('app.url'), '/').route('webhooks.whatsapp', absolute: false), 'token' => CloudWebhookController::verifyToken()]
                : null,
            'alerts' => AlertController::summary(),
        ]);
    }

    /** How an official number or mailbox is connected, without its secrets. */
    private function connection(Device $device): ?array
    {
        return $device->isGateway() ? null : [
            'external_id' => $device->external_id,
            ...array_intersect_key($device->config ?? [], array_flip(['waba_id', 'provider', 'sender_name', 'username', 'imap_host', 'imap_port', 'smtp_host', 'smtp_port', 'tenant_id', 'client_id'])),
        ];
    }

    /**
     * Messages per line per hour over the last 15 days, as [hour (UTC, "Y-m-d H"), received, sent].
     * Hours rather than days, so the page can count days in the viewer's own time zone.
     *
     * @return array<int, list<array{0: string, 1: int, 2: int}>>
     */
    private function activity(): array
    {
        $rows = DB::table('messages')
            ->join('conversations', 'conversations.id', '=', 'messages.conversation_id')
            ->where('messages.sent_at', '>=', now()->subDays(15)->startOfHour())
            ->selectRaw('conversations.device_id as device_id, substr(messages.sent_at, 1, 13) as hour, sum(case when messages.from_me then 0 else 1 end) as received, sum(case when messages.from_me then 1 else 0 end) as sent')
            ->groupBy('device_id', 'hour')
            ->orderBy('hour')
            ->get();

        $byDevice = [];

        foreach ($rows as $row) {
            $byDevice[$row->device_id][] = [$row->hour, (int) $row->received, (int) $row->sent];
        }

        return $byDevice;
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'color' => ['required', Rule::in(Device::COLORS)],
        ]);

        $device = Device::create([...$data, 'webhook_secret' => Str::random(40), 'status' => 'not_linked']);
        $device->update(['session_id' => 'cc-'.$device->id]);

        Inertia::flash('pairing', $device->id);

        return to_route('devices.index');
    }

    public function update(Request $request, Device $device): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'color' => ['required', Rule::in(Device::COLORS)],
            'ticket_rule_id' => ['sometimes', 'nullable', 'integer', 'exists:ticket_rules,id'],
            'auto_ticket_enabled' => ['sometimes', 'boolean'],
        ]);

        if (array_key_exists('ticket_rule_id', $data) && $data['ticket_rule_id'] === null) {
            $data['auto_ticket_enabled'] = false;
        }

        $device->update($data);

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Line saved.')]);

        return back();
    }

    /** Turn auto-tickets on or off for one line, optionally changing its linked rule. */
    public function autoTicket(Request $request, Device $device): RedirectResponse
    {
        $data = $request->validate([
            'ticket_rule_id' => ['sometimes', 'nullable', 'integer', 'exists:ticket_rules,id'],
            'auto_ticket_enabled' => ['sometimes', 'boolean'],
        ]);

        $ruleId = array_key_exists('ticket_rule_id', $data) ? $data['ticket_rule_id'] : $device->ticket_rule_id;
        $enabled = array_key_exists('auto_ticket_enabled', $data) ? (bool) $data['auto_ticket_enabled'] : (bool) $device->auto_ticket_enabled;

        if ($ruleId === null) {
            $enabled = false;
        }

        $device->update([
            'ticket_rule_id' => $ruleId,
            'auto_ticket_enabled' => $enabled,
        ]);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => $enabled
                ? __('Auto-tickets turned on for :name.', ['name' => $device->name])
                : __('Auto-tickets turned off for :name.', ['name' => $device->name]),
        ]);

        return back();
    }

    public function destroy(Device $device): RedirectResponse
    {
        try {
            if ($device->isGateway()) {
                $this->gateway->logout($device->session_id);
                $this->gateway->removeWebhook($device->session_id, $this->webhookUrl($device));
            }
        } catch (GatewayException) {
            // The gateway is down: the keys stay in its data folder until it is unlinked there.
        }
        $device->delete();

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Line removed, with its conversations.')]);

        return to_route('devices.index');
    }

    /** Start pairing, or reconnect a linked number; the QR comes back through status(). */
    public function link(Device $device): JsonResponse
    {
        abort_unless($device->isGateway(), 404);
        try {
            $this->gateway->addWebhook($device->session_id, $this->webhookUrl($device), $device->webhook_secret);

            return response()->json($this->sync($device, $this->gateway->start($device->session_id)));
        } catch (GatewayException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }
    }

    public function status(Device $device): JsonResponse
    {
        abort_unless($device->isGateway(), 404);
        try {
            return response()->json($this->sync($device, $this->gateway->session($device->session_id)));
        } catch (GatewayException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }
    }

    /** The groups this line is in, for the Lines page (their ids are what automations send to). */
    public function groups(Device $device, ChatService $service): JsonResponse
    {
        try {
            return response()->json(['groups' => $service->groups($device)]);
        } catch (ValidationException $e) {
            return response()->json(['message' => collect($e->errors())->flatten()->first()], 502);
        }
    }

    public function logout(Device $device): RedirectResponse
    {
        abort_unless($device->isGateway(), 404);
        try {
            $this->sync($device, $this->gateway->logout($device->session_id));
            // Unlinked on purpose: forget the number, so the monitor does not report it as down.
            $device->update(['phone' => null, 'wa_name' => null, 'offline_since' => null, 'alerted_at' => null]);
            Inertia::flash('toast', ['type' => 'success', 'message' => __(':name unlinked.', ['name' => $device->name])]);
        } catch (GatewayException $e) {
            Inertia::flash('toast', ['type' => 'error', 'message' => $e->getMessage()]);
        }

        return back();
    }

    /** Save what the gateway says about a session, and return what the pairing screen needs. */
    private function sync(Device $device, array $session): array
    {
        $device->status = $session['status'] ?? 'not_linked';
        if ($me = $session['me'] ?? null) {
            $device->phone = $me['phone'] ?? $device->phone;
            $device->wa_name = $me['name'] ?? $device->wa_name;
            $device->linked_at ??= now();
        }
        if (in_array($device->status, ['not_linked', 'logged_out'], true)) {
            $device->linked_at = null;
        }
        $device->save();

        return [...$device->toCard(), 'qr' => $session['qr'] ?? null, 'error' => $session['error'] ?? null];
    }

    private function webhookUrl(Device $device): string
    {
        $base = config('services.wa_gateway.webhook_base') ?: config('app.url');

        return rtrim($base, '/').route('webhooks.gateway', $device, false);
    }
}
