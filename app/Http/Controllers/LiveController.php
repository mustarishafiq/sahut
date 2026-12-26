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
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Inertia\Inertia;
use Inertia\Response;

/** The shop as it happens: every question as a bar that grows until somebody answers it. */
class LiveController extends Controller
{
    /** Minutes the page can look back. */
    public const SPANS = [30, 60, 180];

    /** An answer to a question older than this, asked before the span, is not drawn. */
    private const LOOK_BEHIND_HOURS = 24;

    public function __invoke(Request $request): Response
    {
        $span = in_array($request->integer('span'), self::SPANS, true) ? $request->integer('span') : 60;
        $from = CarbonImmutable::now()->subMinutes($span);
        $waiting = Conversation::waitingForReply()->with('assignee:id,name')->orderBy('waiting_since')->get();
        $answered = $this->answered($from);
        $open = Conversation::where('status', 'open')->whereNotNull('assigned_user_id')
            ->selectRaw('assigned_user_id, count(*) as n')->groupBy('assigned_user_id')->pluck('n', 'assigned_user_id');
        $replied = Message::where('from_me', true)->whereNotNull('user_id')->where('sent_at', '>=', now()->subDay())
            ->selectRaw('user_id, max(sent_at) as at')->groupBy('user_id')->pluck('at', 'user_id');

        return Inertia::render('live', [
            'span' => $span,
            'spans' => self::SPANS,
            'now' => now()->toIso8601String(),
            'pulse' => $this->version(),
            'target' => (int) config('reports.reply_target_minutes'),
            'exchanges' => [
                ...$waiting->map(fn (Conversation $c) => [
                    'id' => $c->id,
                    'device_id' => $c->device_id,
                    'name' => $c->displayName(),
                    'start' => CarbonImmutable::parse($c->getAttribute('waiting_since'), 'UTC')->toIso8601String(),
                    'end' => null,
                    'by' => $c->assignee?->name,
                ]),
                ...$answered,
            ],
            'figures' => [
                'waiting' => $waiting->count(),
                'late' => $waiting->filter(fn (Conversation $c) => CarbonImmutable::parse($c->getAttribute('waiting_since'), 'UTC')->lt(now()->subMinutes((int) config('reports.reply_target_minutes'))))->count(),
                'answered' => $answered->count(),
                'typical' => Reports::median($answered->map(fn (array $e) => CarbonImmutable::parse($e['start'])->diffInSeconds($e['end']) / 60)),
                'received' => Message::where('from_me', false)->where('sent_at', '>=', $from)->count(),
            ],
            'feed' => $this->feed(),
            'team' => User::orderBy('name')->get(['id', 'name'])->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'open' => (int) ($open[$u->id] ?? 0),
                'waiting' => $waiting->where('assigned_user_id', $u->id)->count(),
                'replied_at' => isset($replied[$u->id]) ? CarbonImmutable::parse($replied[$u->id], 'UTC')->toIso8601String() : null,
            ])->sortByDesc('replied_at')->values(),
            'lines' => Device::orderBy('id')->get()->map(fn (Device $d) => [
                'id' => $d->id,
                'name' => $d->name,
                'color' => $d->color,
                'channel' => $d->channel,
                'linked' => $d->linked_at !== null,
                'online' => $d->status === 'open',
            ]),
        ]);
    }

    /** Asked every two seconds; the page loads itself again only when this changes. */
    public function pulse(): JsonResponse
    {
        return response()->json(['pulse' => $this->version()]);
    }

    private function version(): string
    {
        return sha1(json_encode([
            Message::max('id'),
            Conversation::max('updated_at'),
            Ticket::count(), Ticket::max('updated_at'),
            Note::max('id'),
            Device::orderBy('id')->pluck('status', 'id'),
        ], JSON_THROW_ON_ERROR));
    }

    /**
     * Questions that got their answer inside the span. A question starts at the customer's first
     * message after our last one, and ends at our next reply that did not fail.
     *
     * @return Collection<int, array{id: int, device_id: int, name: string, start: string, end: string, by: string|null}>
     */
    private function answered(CarbonImmutable $from): Collection
    {
        $chats = Message::query()->join('conversations', 'conversations.id', '=', 'messages.conversation_id')
            ->where('conversations.is_group', false)
            ->where('messages.from_me', true)->where('messages.status', '!=', 'failed')->where('messages.sent_at', '>=', $from)
            ->distinct()->pluck('messages.conversation_id');
        $names = Conversation::whereKey($chats)->get()->keyBy('id');
        $done = collect();

        Message::whereIn('conversation_id', $chats)->where('sent_at', '>=', $from->subHours(self::LOOK_BEHIND_HOURS))
            ->where('status', '!=', 'failed')->with('user:id,name')->orderBy('sent_at')->orderBy('id')
            ->get(['id', 'conversation_id', 'from_me', 'user_id', 'via', 'sent_at'])
            ->groupBy('conversation_id')
            ->each(function (Collection $messages, int $id) use ($names, $from, $done) {
                $asked = null;
                foreach ($messages as $m) {
                    $at = CarbonImmutable::parse($m->sent_at);
                    if (! $m->from_me) {
                        $asked ??= $at;
                    } elseif ($asked !== null) {
                        if ($at->gte($from)) {
                            $done->push([
                                'id' => $id,
                                'device_id' => $names[$id]->device_id,
                                'name' => $names[$id]->displayName(),
                                'start' => $asked->toIso8601String(),
                                'end' => $at->toIso8601String(),
                                'by' => $m->senderLabel(),
                            ]);
                        }
                        $asked = null;
                    }
                }
            });

        return $done->sortBy('start')->values();
    }

    /**
     * What just happened, newest first: messages both ways, tickets opened and resolved.
     *
     * @return Collection<int, array{key: string, kind: string, at: mixed, id: int, device_id: int, name: string, by: string|null, text: string}>
     */
    private function feed(): Collection
    {
        $row = fn (string $kind, Message|Ticket $m, mixed $at, ?string $by, string $text) => [
            'key' => $kind.$m->id,
            'kind' => $kind,
            'at' => $at->toIso8601String(),
            'id' => $m->conversation->id,
            'device_id' => $m->conversation->device_id,
            'name' => $m->conversation->displayName(),
            'by' => $by,
            'text' => $text,
        ];

        return Message::with(['conversation', 'user:id,name'])->where('sent_at', '<=', now()->addMinute())->latest('sent_at')->latest('id')->limit(25)->get()
            ->toBase()->map(fn (Message $m) => $row($m->from_me ? 'out' : 'in', $m, $m->sent_at, $m->senderLabel(), $m->preview()))
            ->concat(Ticket::with(['conversation', 'opener:id,name'])->latest('created_at')->limit(10)->get()
                ->toBase()->map(fn (Ticket $t) => $row('opened', $t, $t->created_at, $t->opener?->name, "#{$t->id} {$t->subject}")))
            ->concat(Ticket::with(['conversation', 'resolver:id,name'])->whereNotNull('resolved_at')->latest('resolved_at')->limit(10)->get()
                ->toBase()->map(fn (Ticket $t) => $row('resolved', $t, $t->resolved_at, $t->resolver?->name, "#{$t->id} {$t->subject}")))
            ->sortByDesc('at')->take(25)->values();
    }
}
