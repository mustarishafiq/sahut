<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Label;
use App\Models\Message;
use App\Models\Note;
use App\Models\Requester;
use App\Models\Ticket;
use App\Models\User;
use App\Services\GatewayException;
use App\Services\WhatsAppCloud;
use App\Services\WhatsAppGateway;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class InboxController extends Controller
{
    public const VIEWS = ['open', 'mine', 'mentions', 'done', 'all'];

    public function index(Request $request, WhatsAppGateway $gateway, WhatsAppCloud $cloud, ?Conversation $conversation = null): Response
    {
        $view = in_array($request->query('view'), self::VIEWS, true) ? $request->query('view') : 'open';
        $line = $request->integer('line') ?: null;
        $label = $request->integer('label') ?: null;
        $q = trim((string) $request->query('q'));
        $userId = $request->user()->id;

        $scoped = fn (string $v): Builder => Conversation::query()
            ->when($line, fn ($w) => $w->where('device_id', $line))
            ->when($label, fn ($w) => $w->whereHas('labels', fn ($l) => $l->where('labels.id', $label)))
            ->when($v === 'mentions', fn ($w) => $w->whereHas('notes.mentioned', fn ($u) => $u->where('users.id', $userId)))
            ->when($v === 'open', fn ($w) => $w->where('status', 'open'))
            ->when($v === 'mine', fn ($w) => $w->where('status', 'open')->where('assigned_user_id', $userId))
            ->when($v === 'done', fn ($w) => $w->where('status', 'done'));

        $conversations = $scoped($view)
            ->with(['assignee:id,name', 'labels', 'openTicket'])
            ->when($q !== '', fn ($w) => $w->where(fn ($s) => $s->where('title', 'like', "%{$q}%")
                ->orWhere('subject', 'like', "%{$q}%")
                ->orWhere('email', 'like', "%{$q}%")
                ->when(preg_replace('/\D+/', '', $q), fn ($s, $digits) => $s->orWhere('phone', 'like', "%{$digits}%"))))
            ->orderByDesc('last_message_at')
            ->limit(200)
            ->get();

        if ($conversation && $conversation->unread_count > 0) {
            $this->markRead($conversation, $gateway, $cloud);
        }

        // Opening a chat counts as seeing the notes in it that mention you.
        if ($conversation) {
            DB::table('note_mentions')->where('user_id', $userId)->whereNull('seen_at')
                ->whereIn('note_id', $conversation->notes()->select('id'))
                ->update(['seen_at' => now()]);
        }

        Requester::addPhotos($conversation ? $conversations->toBase()->push($conversation) : $conversations->toBase());

        return Inertia::render('inbox', [
            'devices' => Device::orderBy('id')->get()->map->toCard(),
            'conversations' => $conversations->map->toRow(),
            'counts' => [
                'open' => $scoped('open')->count(),
                'mine' => $scoped('mine')->count(),
                'unread' => $scoped('open')->sum('unread_count'),
                'mentions' => DB::table('note_mentions')->where('user_id', $userId)->whereNull('seen_at')->count(),
            ],
            'filters' => ['view' => $view, 'line' => $line, 'label' => $label, 'q' => $q],
            'labels' => Label::orderBy('name')->get()->map->toChip(),
            'ticketTypes' => Ticket::types(),
            'users' => User::orderBy('name')->get(['id', 'name']),
            'active' => $conversation ? [
                ...$conversation->load(['assignee:id,name', 'labels', 'openTicket'])->toRow(),
                ...$conversation->replyInfo(),
                // The ticket in hand, else the last one resolved, so it can be reopened.
                'ticket' => ($conversation->openTicket ?? $conversation->tickets()->latest('id')->first())?->load(['opener:id,name', 'resolver:id,name', 'rule:id,name'])->toItem(),
                'requester' => Requester::infoFor($conversation),
                'notes' => $conversation->notes()->with('user:id,name')->latest()->limit(200)->get()->map(fn (Note $n) => $n->toItem($userId)),
                'messages' => $conversation->messages()->with('user:id,name')->orderByDesc('sent_at')->orderByDesc('id')->limit(150)->get()->reverse()->values()->map->toBubble(),
            ] : null,
        ]);
    }

    /** Clear the unread count here, and blue-tick the newest message on the phone (best effort). */
    private function markRead(Conversation $conversation, WhatsAppGateway $gateway, WhatsAppCloud $cloud): void
    {
        $conversation->update(['unread_count' => 0]);
        $last = $conversation->messages()->where('from_me', false)->whereNotNull('wa_key')->latest('sent_at')->first();
        if (! $last) {
            return;
        }
        try {
            $conversation->device->isCloud()
                ? $cloud->markRead($conversation->device, $last->wa_id)
                : $gateway->markRead($conversation->device->session_id, $last->wa_key);
        } catch (GatewayException) {
            // The number is offline; it is read here all the same.
        }
    }
}
