<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Requester;
use App\Models\Ticket;
use App\Models\TicketBlock;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Tickets: opened from a chat, answered in the Inbox, moved along on the board. */
class TicketController extends Controller
{
    /** Cards per column; past that, search or filter. */
    private const LIMIT = 100;

    /** How far back the board shows resolved tickets. A search looks through all of them. */
    private const RESOLVED_DAYS = 7;

    public function index(Request $request): Response|RedirectResponse
    {
        // Links from before the board: a ticket is read in its chat.
        if ($ticket = $request->integer('ticket')) {
            $chat = Ticket::whereKey($ticket)->value('conversation_id');

            return $chat ? to_route('inbox', $chat) : to_route('tickets.index');
        }

        $mine = $request->boolean('mine');
        $priority = in_array($request->query('priority'), Ticket::PRIORITIES, true) ? $request->query('priority') : null;
        $type = array_key_exists((string) $request->query('type'), Ticket::TYPES) ? $request->query('type') : null;
        $line = $request->integer('line') ?: null;
        $q = trim((string) $request->query('q', ''));

        $found = fn () => Ticket::query()
            ->when($mine, fn ($w) => $w->whereHas('conversation', fn ($c) => $c->where('assigned_user_id', $request->user()->id)))
            ->when($line, fn ($w) => $w->whereHas('conversation', fn ($c) => $c->where('device_id', $line)))
            ->when($priority, fn ($w) => $w->where('priority', $priority))
            ->when($type, fn ($w) => $w->where('type', $type))
            ->when($q !== '', fn ($w) => $w->where(fn ($s) => $s
                ->where('subject', 'like', "%{$q}%")
                ->when(ctype_digit(ltrim($q, '#')), fn ($s) => $s->orWhere('id', (int) ltrim($q, '#')))
                ->orWhereHas('conversation', fn ($c) => $c->where('title', 'like', "%{$q}%")
                    ->when(preg_replace('/\D/', '', $q), fn ($c, $digits) => $c->orWhere('phone', 'like', "%{$digits}%")))));

        $columns = [];
        $counts = [];

        foreach (Ticket::STATUSES as $status) {
            $rows = $found()->where('status', $status)
                ->when($status === 'resolved' && $q === '', fn ($w) => $w->where('resolved_at', '>=', now()->subDays(self::RESOLVED_DAYS)));
            $counts[$status] = (clone $rows)->count();
            $tickets = $rows
                ->with(['conversation:id,device_id,title,phone,email,is_group,assigned_user_id,unread_count,last_message_from_me', 'conversation.assignee:id,name'])
                // Most urgent and longest waiting on top while in hand; last resolved on top after.
                ->when($status === 'resolved', fn ($w) => $w->orderByDesc('resolved_at'), fn ($w) => $w
                    ->orderByRaw("case priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end")
                    ->orderBy('id'))
                ->limit(self::LIMIT)
                ->get();
            Requester::addPhotos($tickets->toBase()->pluck('conversation'));
            $columns[$status] = $tickets->map(fn (Ticket $t) => $this->card($t));
        }

        return Inertia::render('tickets', [
            'columns' => $columns,
            'counts' => $counts,
            'mineCount' => Ticket::unresolved()->whereHas('conversation', fn ($c) => $c->where('assigned_user_id', $request->user()->id))->count(),
            'resolvedDays' => self::RESOLVED_DAYS,
            'filters' => ['mine' => $mine, 'priority' => $priority, 'type' => $type, 'line' => $line, 'q' => $q],
            'types' => Ticket::types(),
            'devices' => Device::orderBy('name')->get(['id', 'name', 'color']),
        ]);
    }

    /** @return array<string, mixed> */
    private function card(Ticket $ticket): array
    {
        $chat = $ticket->conversation;

        return [
            ...$ticket->toChip(),
            'subject' => $ticket->subject,
            'type' => $ticket->type,
            'auto' => $ticket->ticket_rule_id !== null,
            'opened_at' => $ticket->created_at->toIso8601String(),
            'resolved_at' => $ticket->resolved_at?->toIso8601String(),
            'conversation' => [
                'id' => $chat->id,
                'device_id' => $chat->device_id,
                'name' => $chat->displayName(),
                'photo' => $chat->photo,
                'is_group' => $chat->is_group,
                // They wrote last: the ball is with us.
                'unanswered' => ! $chat->last_message_from_me,
                'assignee' => $chat->assignee ? ['id' => $chat->assignee->id, 'name' => $chat->assignee->name] : null,
            ],
        ];
    }

    /** Open a ticket in a chat. A chat holds one unresolved ticket at a time. */
    public function store(Request $request, Conversation $conversation): RedirectResponse
    {
        $data = $request->validate([
            'subject' => ['required', 'string', 'max:160'],
            'priority' => ['required', Rule::in(Ticket::PRIORITIES)],
            'type' => ['nullable', Rule::in(array_keys(Ticket::TYPES))],
        ], ['subject.required' => __('Say what the ticket is about.')]);

        if ($conversation->openTicket()->exists()) {
            return back()->withErrors(['subject' => __('This chat already has a ticket being worked on. Resolve it first.')]);
        }

        $conversation->tickets()->create([...$data, 'subject' => trim($data['subject']), 'opened_by' => $request->user()->id]);
        $conversation->update(['status' => 'open']);

        return back();
    }

    public function update(Request $request, Ticket $ticket): RedirectResponse
    {
        $data = $request->validate([
            'subject' => ['sometimes', 'string', 'max:160'],
            'status' => ['sometimes', Rule::in(Ticket::STATUSES)],
            'priority' => ['sometimes', Rule::in(Ticket::PRIORITIES)],
            'type' => ['sometimes', 'nullable', Rule::in(array_keys(Ticket::TYPES))],
        ]);

        if (($data['status'] ?? null) === 'resolved') {
            unset($data['status']);
            $ticket->update($data);
            $ticket->resolve($request->user()->id);
            // A resolved ticket closes the chat it was in.
            $ticket->conversation->update(['status' => 'done']);
        } elseif (isset($data['status']) && $ticket->status === 'resolved') {
            if ($ticket->conversation->openTicket()->exists()) {
                return back()->withErrors(['status' => __('This chat already has another ticket being worked on.')]);
            }
            $ticket->update([...$data, 'resolved_at' => null, 'resolved_by' => null]);
            $ticket->conversation->update(['status' => 'open']);
        } else {
            $ticket->update($data);
        }

        return back();
    }

    /** What the delete dialog must say: who can be blocked, and how many tickets can go with this one. */
    public function removal(Ticket $ticket): JsonResponse
    {
        $chat = $ticket->conversation;

        return response()->json([
            'sender' => $chat->is_group ? $chat->displayName() : ($chat->phone ?: $chat->email ?: $chat->displayName()),
            'blocked' => TicketBlock::covers($chat),
            'siblings' => $ticket->untouchedSiblings()->count(),
        ]);
    }

    /**
     * Delete a ticket opened by mistake; the chat and its messages stay. Owners and admins can also
     * block the sender from opening tickets, and clear their other automatic tickets nobody has touched.
     */
    public function destroy(Request $request, Ticket $ticket): RedirectResponse
    {
        $request->validate(['block' => ['boolean'], 'siblings' => ['boolean']]);
        $block = $request->boolean('block');
        $siblings = $request->boolean('siblings');

        if ($block || $siblings) {
            Gate::authorize('manage');
        }

        $deleted = DB::transaction(function () use ($request, $ticket, $block, $siblings): int {
            if ($block) {
                TicketBlock::add($ticket->conversation, $request->user()->id);
            }
            $others = $siblings ? (int) $ticket->untouchedSiblings()->delete() : 0;
            $ticket->delete();

            return $others + 1;
        });

        Inertia::flash('toast', ['type' => 'success', 'message' => match (true) {
            $block && $deleted > 1 => __(':count tickets deleted and the sender blocked.', ['count' => $deleted]),
            $block => __('Ticket deleted and the sender blocked.'),
            $deleted > 1 => __(':count tickets deleted.', ['count' => $deleted]),
            default => __('Ticket deleted.'),
        }]);

        return back();
    }
}
