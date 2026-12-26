<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Message;
use App\Models\Note;
use App\Models\Ticket;
use App\Models\User;
use App\Services\Reports;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** The first page: who has waited longest, and what is on your own plate. */
class TodayController extends Controller
{
    private const LIMIT = 60;

    public function __invoke(Request $request): Response
    {
        $me = $request->user()->id;
        $report = Reports::for('today', null)->summary();

        $waiting = $this->waiting()->with(['assignee:id,name', 'openTicket'])->orderBy('waiting_since')->get();
        $open = Conversation::where('status', 'open')->whereNotNull('assigned_user_id')
            ->selectRaw('assigned_user_id, count(*) as n')->groupBy('assigned_user_id')->pluck('n', 'assigned_user_id');

        $tickets = fn () => Ticket::unresolved()->whereHas('conversation', fn ($c) => $c->where('assigned_user_id', $me));
        $mentions = fn () => Note::whereHas('mentioned', fn ($u) => $u->where('users.id', $me)->whereNull('note_mentions.seen_at'));

        return Inertia::render('today', [
            'waiting' => $waiting->take(self::LIMIT)->map(fn (Conversation $c) => [
                'id' => $c->id,
                'device_id' => $c->device_id,
                'name' => $c->displayName(),
                'preview' => $c->last_message_preview,
                'unread' => $c->unread_count,
                'since' => CarbonImmutable::parse($c->getAttribute('waiting_since'), 'UTC')->toIso8601String(),
                'assignee' => $c->assignee ? ['id' => $c->assignee->id, 'name' => $c->assignee->name] : null,
                'ticket' => $c->openTicket?->toChip(),
            ]),
            'counts' => [
                'waiting' => $waiting->count(),
                'mine' => $waiting->where('assigned_user_id', $me)->count(),
                'unassigned' => $waiting->whereNull('assigned_user_id')->count(),
            ],
            'target' => (int) config('reports.reply_target_minutes'),
            'today' => [
                'received' => $report['received'],
                'sent' => $report['sent'],
                'new_chats' => $report['new_chats'],
                'first_reply' => $report['first_reply'],
                'within_target' => $report['within_target'],
            ],
            'tickets' => [
                'total' => $tickets()->count(),
                'items' => $tickets()->with('conversation:id,title,phone,email,is_group')
                    ->orderByRaw("case priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end")
                    ->orderBy('id')->limit(5)->get()
                    ->map(fn (Ticket $t) => [
                        ...$t->toChip(),
                        'subject' => $t->subject,
                        'conversation_id' => $t->conversation_id,
                        'name' => $t->conversation->displayName(),
                        'opened_at' => $t->created_at->toIso8601String(),
                    ]),
            ],
            'mentions' => $mentions()->with(['user:id,name', 'conversation'])->latest('id')->limit(5)->get()
                ->map(fn (Note $n) => [
                    'id' => $n->id,
                    'body' => $n->body,
                    'at' => $n->created_at->toIso8601String(),
                    'author' => $n->user?->name,
                    'conversation_id' => $n->conversation_id,
                    'name' => $n->conversation->displayName(),
                ]),
            'team' => User::orderBy('name')->get(['id', 'name'])->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'open' => (int) ($open[$u->id] ?? 0),
                'waiting' => $waiting->where('assigned_user_id', $u->id)->count(),
            ]),
            'devices' => Device::orderBy('id')->get(['id', 'name', 'color', 'channel']),
        ]);
    }

    /**
     * Open chats where the customer wrote last, with when they began to wait: their first message
     * after our last one. Groups are left out, as nobody there waits for one answer.
     *
     * @return Builder<Conversation>
     */
    private function waiting(): Builder
    {
        return Conversation::query()
            ->where('status', 'open')
            ->where('is_group', false)
            ->where('last_message_from_me', false)
            ->whereHas('messages', fn ($m) => $m->where('from_me', false))
            ->select('conversations.*')
            ->selectSub(
                Message::query()->selectRaw('min(sent_at)')
                    ->whereColumn('messages.conversation_id', 'conversations.id')
                    ->where('from_me', false)
                    ->whereRaw("sent_at > coalesce((select max(ours.sent_at) from messages as ours where ours.conversation_id = conversations.id and ours.from_me = 1 and ours.status != 'failed'), '1970-01-01')"),
                'waiting_since',
            )
            ->whereNotNull('last_message_at');
    }
}
