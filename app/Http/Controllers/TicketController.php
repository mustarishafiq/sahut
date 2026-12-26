<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Note;
use App\Models\Requester;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Helpdesk tickets: opened from a chat, worked on in the Inbox, listed on the Tickets page. */
class TicketController extends Controller
{
    public const VIEWS = ['active', 'open', 'waiting', 'resolved', 'all'];

    public function index(Request $request): Response
    {
        $view = in_array($request->query('view'), self::VIEWS, true) ? $request->query('view') : 'active';
        $priority = in_array($request->query('priority'), Ticket::PRIORITIES, true) ? $request->query('priority') : null;
        $type = array_key_exists((string) $request->query('type'), Ticket::TYPES) ? $request->query('type') : null;
        $q = trim((string) $request->query('q', ''));

        $tickets = Ticket::query()
            ->with(['conversation:id,device_id,title,phone,email,is_group,assigned_user_id', 'conversation.assignee:id,name', 'opener:id,name', 'resolver:id,name', 'rule:id,name'])
            ->when($view === 'active', fn ($w) => $w->unresolved())
            ->when(in_array($view, Ticket::STATUSES, true), fn ($w) => $w->where('status', $view))
            ->when($priority, fn ($w) => $w->where('priority', $priority))
            ->when($type, fn ($w) => $w->where('type', $type))
            ->when($q !== '', fn ($w) => $w->where(fn ($s) => $s
                ->where('subject', 'like', "%{$q}%")
                ->when(ctype_digit(ltrim($q, '#')), fn ($s) => $s->orWhere('id', (int) ltrim($q, '#')))
                ->orWhereHas('conversation', fn ($c) => $c->where('title', 'like', "%{$q}%")
                    ->when(preg_replace('/\D/', '', $q), fn ($c, $digits) => $c->orWhere('phone', 'like', "%{$digits}%")))))
            // Most urgent first while work is in hand; newest first otherwise.
            ->when($view !== 'resolved', fn ($w) => $w->orderByRaw("case status when 'open' then 0 when 'waiting' then 1 else 2 end")
                ->orderByRaw("case priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end"))
            ->latest('id')
            ->paginate(50)
            ->withQueryString()
            ->through(fn (Ticket $t) => [
                ...$t->toItem(),
                'updated_at' => $t->updated_at->toIso8601String(),
                'conversation' => [
                    'id' => $t->conversation->id,
                    'device_id' => $t->conversation->device_id,
                    'name' => $t->conversation->displayName(),
                    'assignee' => $t->conversation->assignee ? ['id' => $t->conversation->assignee->id, 'name' => $t->conversation->assignee->name] : null,
                ],
            ]);

        return Inertia::render('tickets', [
            'tickets' => $tickets,
            'counts' => [
                'open' => Ticket::where('status', 'open')->count(),
                'waiting' => Ticket::where('status', 'waiting')->count(),
                'urgent' => Ticket::unresolved()->whereIn('priority', ['urgent', 'high'])->count(),
                'resolved_today' => Ticket::where('status', 'resolved')->where('resolved_at', '>=', now()->startOfDay())->count(),
            ],
            'filters' => ['view' => $view, 'priority' => $priority, 'type' => $type, 'q' => $q],
            'types' => Ticket::TYPES,
            'devices' => Device::orderBy('name')->get()->map->toCard(),
            'users' => User::orderBy('name')->get(['id', 'name']),
            'selected' => $this->detail($request),
        ]);
    }

    /**
     * The ticket picked in the list (?ticket=), with what is needed to work it without
     * leaving the page: its chat, the team's notes and who asked.
     */
    private function detail(Request $request): ?array
    {
        $ticket = $request->integer('ticket') ? Ticket::with(['opener:id,name', 'resolver:id,name', 'rule:id,name'])->find($request->integer('ticket')) : null;

        if (! $ticket) {
            return null;
        }

        $conversation = $ticket->conversation->load(['assignee:id,name', 'labels', 'openTicket']);

        return [
            'ticket' => [...$ticket->toItem(), 'updated_at' => $ticket->updated_at->toIso8601String()],
            'conversation' => [...$conversation->toRow(), ...$conversation->replyInfo()],
            'requester' => Requester::infoFor($conversation),
            'notes' => $conversation->notes()->with('user:id,name')->latest()->limit(100)->get()->map(fn (Note $n) => $n->toItem($request->user()->id)),
            'messages' => $conversation->messages()->with('user:id,name')->orderByDesc('sent_at')->orderByDesc('id')->limit(80)->get()->reverse()->values()->map->toBubble(),
        ];
    }

    /** Open a ticket in a chat. A chat holds one unresolved ticket at a time. */
    public function store(Request $request, Conversation $conversation): RedirectResponse
    {
        $data = $request->validate([
            'subject' => ['required', 'string', 'max:160'],
            'priority' => ['required', Rule::in(Ticket::PRIORITIES)],
            'type' => ['nullable', Rule::in(array_keys(Ticket::TYPES))],
        ], ['subject.required' => 'Say what the ticket is about.']);

        if ($conversation->openTicket()->exists()) {
            return back()->withErrors(['subject' => 'This chat already has a ticket being worked on. Resolve it first.']);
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
                return back()->withErrors(['status' => 'This chat already has another ticket being worked on.']);
            }
            $ticket->update([...$data, 'resolved_at' => null, 'resolved_by' => null]);
            $ticket->conversation->update(['status' => 'open']);
        } else {
            $ticket->update($data);
        }

        return back();
    }
}
