<?php

namespace App\Services\Mcp;

use App\Http\Middleware\AuthenticateMcpClient;
use App\Models\Conversation;
use App\Models\Device;
use App\Models\LineAlert;
use App\Models\Message;
use App\Models\Setting;
use App\Models\User;
use App\Services\GatewayException;
use App\Services\ReplySender;
use App\Services\WhatsAppGateway;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/** What the API may read and do in the inbox; the controllers stay thin and the Inbox rules stay in one place. */
class ChatService
{
    public function __construct(private ReplySender $sender, private WhatsAppGateway $gateway) {}

    /** @return Collection<int, Device> */
    public function lines(): Collection
    {
        return Device::orderBy('id')->get();
    }

    /** @param array{status?: string, line_id?: int, search?: string, unread_only?: bool, handled_by_id?: int, sort_by?: string, sort_order?: string, per_page?: int} $f */
    public function conversations(array $f): LengthAwarePaginator
    {
        $search = trim((string) ($f['search'] ?? ''));
        $digits = preg_replace('/\D+/', '', $search);

        return Conversation::query()
            ->with(['device:id,channel,name,color', 'assignee:id,name'])
            ->when(($f['status'] ?? 'all') !== 'all', fn ($q) => $q->where('status', $f['status']))
            ->when($f['line_id'] ?? null, fn ($q, $id) => $q->where('device_id', $id))
            ->when($f['handled_by_id'] ?? null, fn ($q, $id) => $q->where('assigned_user_id', $id))
            ->when($f['unread_only'] ?? false, fn ($q) => $q->where('unread_count', '>', 0))
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w->where('title', 'like', "%{$search}%")->orWhere('subject', 'like', "%{$search}%")
                ->when($digits !== '', fn ($d) => $d->orWhere('phone', 'like', "%{$digits}%"))))
            ->orderBy(match ($f['sort_by'] ?? 'last_message_at') {
                'unread' => 'unread_count',
                'created_at' => 'created_at',
                default => 'last_message_at',
            }, ($f['sort_order'] ?? 'desc') === 'asc' ? 'asc' : 'desc')
            ->orderByDesc('id')
            ->paginate($f['per_page'] ?? 50);
    }

    public function messages(Conversation $conversation, int $perPage): LengthAwarePaginator
    {
        // Newest first, so page 1 is the latest of the chat.
        return $conversation->messages()->with('user:id,name')->orderByDesc('sent_at')->orderByDesc('id')->paginate($perPage);
    }

    /**
     * Messages after a given id, oldest first, for systems that poll for new ones (your automation tool's trigger).
     * Without after_id: the latest ones, still oldest first.
     *
     * @param  array{after_id?: int, direction?: string, line_id?: int, include_groups?: bool, limit?: int}  $f
     * @return Collection<int, Message>
     */
    public function feed(array $f): Collection
    {
        $limit = $f['limit'] ?? 50;
        $query = Message::query()
            ->with(['user:id,name', 'conversation.device:id,channel,name,color'])
            ->when(($f['direction'] ?? 'incoming') !== 'all', fn ($q) => $q->where('from_me', ($f['direction'] ?? 'incoming') === 'outgoing'))
            ->when($f['line_id'] ?? null, fn ($q, $id) => $q->whereHas('conversation', fn ($c) => $c->where('device_id', $id)))
            ->unless($f['include_groups'] ?? true, fn ($q) => $q->whereHas('conversation', fn ($c) => $c->where('is_group', false)));

        if (array_key_exists('after_id', $f)) {
            return $query->where('id', '>', $f['after_id'])->orderBy('id')->limit($limit)->get();
        }

        return $query->orderByDesc('id')->limit($limit)->get()->reverse()->values();
    }

    /** @param array{status?: string, handled_by_id?: int|null} $data */
    public function update(Conversation $conversation, array $data): Conversation
    {
        $changes = [];
        if (array_key_exists('status', $data)) {
            $changes['status'] = $data['status'];
        }
        if (array_key_exists('handled_by_id', $data)) {
            $changes['assigned_user_id'] = $data['handled_by_id'];
        }
        $conversation->update($changes);

        return $conversation->fresh(['device:id,channel,name,color', 'assignee:id,name']);
    }

    /**
     * Reply in a conversation. A staff token replies as that person; the MCP key replies as "AI assistant",
     * and only when an admin has allowed it in Settings › AI access.
     *
     * @throws AuthorizationException|ValidationException
     */
    public function reply(Conversation $conversation, ?User $user, string $text): Message
    {
        $this->mustBeAllowedToSend($user);

        try {
            return $this->sender->send($conversation, $user, $text, null, $user ? 'api' : 'ai')->load('user:id,name');
        } catch (GatewayException $e) {
            throw ValidationException::withMessages(['text' => $e->getMessage()]);
        }
    }

    /**
     * The WhatsApp groups a line is in, with the chat each already has here (if any).
     *
     * @return list<array{id: string, name: ?string, members: ?int, only_admins_can_send: bool, conversation_id: ?int}>
     *
     * @throws ValidationException
     */
    public function groups(Device $device): array
    {
        if (! $device->isGateway()) {
            throw ValidationException::withMessages(['line' => 'Only WhatsApp lines linked by QR code have groups.']);
        }
        try {
            $groups = $this->gateway->groups($device->session_id);
        } catch (GatewayException $e) {
            throw ValidationException::withMessages(['line' => $e->getMessage()]);
        }
        $chats = Conversation::where('device_id', $device->id)->where('is_group', true)->pluck('id', 'chat_jid');

        return array_map(fn ($g) => [
            'id' => $g['id'],
            'name' => $g['name'] ?? null,
            'members' => $g['size'] ?? null,
            'only_admins_can_send' => (bool) ($g['onlyAdminsCanSend'] ?? false),
            'conversation_id' => $chats[$g['id']] ?? null,
        ], $groups);
    }

    /**
     * Send one message to a phone number or a group id from a line. An existing chat with it on the line is used;
     * otherwise a new chat is opened, and dropped again if the message could not be sent.
     * Each line may do this only so often an hour (config mcp.send_to_number_per_hour): this is not a broadcast tool.
     *
     * @throws AuthorizationException|ValidationException|HttpException
     */
    public function sendToNumber(Device $device, ?User $user, string $to, string $text): Message
    {
        $this->mustBeAllowedToSend($user);

        if ($device->isEmail()) {
            throw ValidationException::withMessages(['to' => "{$device->name} is a mailbox, not a WhatsApp number."]);
        }
        $to = trim($to);
        $group = Conversation::isGroupId($to);
        $phone = $group ? null : self::phoneDigits($to);
        if ($group && ! $device->isGateway()) {
            throw ValidationException::withMessages(['to' => 'Only WhatsApp lines linked by QR code can send to groups.']);
        }
        if (! $group && $phone === null) {
            throw ValidationException::withMessages(['to' => 'Give a phone number with its country code (for example 60123456789), or a group id ending in @g.us.']);
        }

        $limit = max(1, (int) config('mcp.send_to_number_per_hour', 30));
        $bucket = "send-to-number:{$device->id}";
        if (RateLimiter::tooManyAttempts($bucket, $limit)) {
            throw new HttpException(429, "{$device->name} has already sent {$limit} messages to numbers and groups in the last hour, the most allowed. Sahut does not send in bulk; try again later.");
        }
        RateLimiter::hit($bucket, 3600);

        $conversation = $group
            ? Conversation::where('device_id', $device->id)->where('chat_jid', $to)->first()
            : Conversation::where('device_id', $device->id)
                ->where('is_group', false)
                ->where(fn ($q) => $q->where('phone', $phone)->orWhere('chat_jid', "{$phone}@s.whatsapp.net"))
                ->orderByDesc('last_message_at')
                ->first();
        $opened = $conversation === null;
        $conversation ??= Conversation::create($group
            ? ['device_id' => $device->id, 'chat_jid' => $to, 'title' => $this->groupName($device, $to), 'is_group' => true, 'status' => 'open']
            : ['device_id' => $device->id, 'chat_jid' => "{$phone}@s.whatsapp.net", 'phone' => $phone, 'is_group' => false, 'status' => 'open']);
        $conversation->setRelation('device', $device);

        try {
            $message = $this->sender->send($conversation, $user, $text, null, $user ? 'api' : 'ai');
        } catch (GatewayException $e) {
            if ($opened) {
                $conversation->delete();
            }
            throw ValidationException::withMessages(['to' => $e->getMessage()]);
        }

        return $message->load(['user:id,name', 'conversation.device:id,channel,name,color', 'conversation.assignee:id,name']);
    }

    /**
     * The group's name for a new chat. Refuses a group the line is not in; when the gateway cannot say,
     * the name is left out (the next message in the group names the chat) and sending decides.
     *
     * @throws ValidationException
     */
    private function groupName(Device $device, string $id): ?string
    {
        try {
            $groups = collect($this->gateway->groups($device->session_id));
        } catch (GatewayException) {
            return null;
        }
        $hit = $groups->firstWhere('id', $id);
        if ($hit === null) {
            throw ValidationException::withMessages(['to' => "{$device->name} is not in the group {$id}. Get the line's groups to see which ones it can send to."]);
        }

        return $hit['name'] ?? null;
    }

    /** Digits with the country code; a number starting with 0 is read as Malaysian (60). Null when it cannot be a phone number. */
    public static function phoneDigits(string $to): ?string
    {
        $digits = preg_replace('/\D+/', '', $to);
        if (str_starts_with($digits, '0')) {
            $digits = '6'.$digits;
        }

        return strlen($digits) >= 8 && strlen($digits) <= 15 ? $digits : null;
    }

    /** @throws AuthorizationException */
    private function mustBeAllowedToSend(?User $user): void
    {
        if (! $user && Setting::get(AuthenticateMcpClient::ALLOW_AI_SEND) !== '1') {
            throw new AuthorizationException('The MCP key can only read. To send messages, turn on "AI can reply" in Settings › AI access.');
        }
    }

    public function summary(): array
    {
        $open = Conversation::where('status', 'open');
        $today = now(config('services.alerts.timezone'))->startOfDay()->utc();

        return [
            'open' => (clone $open)->count(),
            'unread_messages' => (int) (clone $open)->sum('unread_count'),
            'waiting_reply' => (clone $open)->where('last_message_from_me', false)->count(),
            'unhandled' => (clone $open)->whereNull('assigned_user_id')->count(),
            'done' => Conversation::where('status', 'done')->count(),
            'messages_today' => [
                'received' => Message::where('from_me', false)->where('sent_at', '>=', $today)->count(),
                'sent' => Message::where('from_me', true)->where('sent_at', '>=', $today)->count(),
            ],
            'lines' => [
                'total' => Device::count(),
                'online' => Device::where('status', 'open')->count(),
                'down' => Device::linked()->where('status', '!=', 'open')->count(),
            ],
        ];
    }

    public function alerts(int $perPage): LengthAwarePaginator
    {
        return LineAlert::with('via:id,name')->latest('id')->paginate($perPage);
    }

    /** @return Collection<int, User> */
    public function agents(): Collection
    {
        return User::orderBy('name')->withCount(['assignedConversations as open_conversations' => fn ($q) => $q->where('status', 'open')])->get(['id', 'name']);
    }
}
