<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Label;
use App\Models\Message;
use App\Models\Note;
use App\Models\Requester;
use App\Models\Ticket;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Everyone who has written to us, one entry per phone number or email address however many
 * lines they used. A customer is addressed by any of their chats, so no number stands in a link.
 */
class CustomerController extends Controller
{
    public const VIEWS = ['all', 'open', 'new'];

    private const KEY = "coalesce(nullif(conversations.phone, ''), conversations.email)";

    public function index(Request $request): Response
    {
        $view = in_array($request->query('view'), self::VIEWS, true) ? $request->query('view') : 'all';
        $label = $request->integer('label') ?: null;
        $q = trim((string) $request->query('q', ''));

        $count = fn (string $v) => DB::query()->fromSub($this->people($v), 'people')->count();

        $customers = $this->people($view)
            ->when($label, fn ($w) => $w->whereIn(DB::raw(self::KEY), Conversation::query()->selectRaw(self::KEY)
                ->whereHas('labels', fn ($l) => $l->where('labels.id', $label))))
            ->when($q !== '', fn ($w) => $w->whereIn(DB::raw(self::KEY), $this->matching($q)))
            ->orderByDesc('last_at')
            ->paginate(50)
            ->withQueryString();

        $chats = Conversation::whereIn(DB::raw(self::KEY), collect($customers->items())->pluck('person'))
            ->where('is_group', false)->with(['labels', 'openTicket'])->orderByDesc('last_message_at')->get()
            ->groupBy(fn (Conversation $c) => (string) ($c->phone ?: $c->email));
        $known = Requester::whereIn('phone', $chats->keys())->orWhereIn('email', $chats->keys())->get()
            ->keyBy(fn (Requester $r) => (string) ($r->phone ?: $r->email));

        return Inertia::render('customers/index', [
            'customers' => $customers->through(function (\stdClass $row) use ($chats, $known) {
                /** @var Collection<int, Conversation> $theirs */
                $theirs = $chats[$row->person];
                $latest = $theirs->first();
                $profile = $known[$row->person] ?? null;

                return [
                    'id' => $latest->id,
                    'name' => $profile?->name ?: $latest->displayName(),
                    'company' => $profile?->company,
                    'phone' => $latest->phone,
                    'email' => $latest->email,
                    'first_at' => CarbonImmutable::parse($row->first_at, 'UTC')->toIso8601String(),
                    'last_at' => $row->last_at ? CarbonImmutable::parse($row->last_at, 'UTC')->toIso8601String() : null,
                    'preview' => $latest->last_message_preview,
                    'open' => $theirs->contains('status', 'open'),
                    'lines' => $theirs->pluck('device_id')->unique()->values(),
                    'labels' => $theirs->flatMap->labels->unique('id')->sortBy('name')->map->toChip()->values(),
                    'ticket' => $theirs->map->openTicket->filter()->first()?->toChip(),
                ];
            }),
            'counts' => ['all' => $count('all'), 'open' => $count('open'), 'new' => $count('new')],
            'filters' => ['view' => $view, 'label' => $label, 'q' => $q],
            'labels' => Label::orderBy('name')->get()->map->toChip(),
            'devices' => Device::orderBy('id')->get(['id', 'name', 'color']),
        ]);
    }

    public function show(Conversation $conversation): Response
    {
        $key = Requester::keyFor($conversation);
        abort_if($conversation->is_group || ! $key, 404);

        $chats = Conversation::where($key)->where('is_group', false)
            ->with(['labels', 'assignee:id,name', 'openTicket'])->orderByDesc('last_message_at')->get();
        $ids = $chats->pluck('id');
        $tickets = Ticket::whereIn('conversation_id', $ids)->with(['resolver:id,name', 'opener:id,name'])->latest('id')->limit(100)->get();
        $notes = Note::whereIn('conversation_id', $ids)->with('user:id,name')->latest('id')->limit(50)->get();

        return Inertia::render('customers/show', [
            'customer' => [
                'id' => $conversation->id,
                'name' => $chats->first()->displayName(),
                'phone' => $conversation->phone,
                'email' => $conversation->email,
                'profile' => Requester::with('editor:id,name')->where($key)->first()?->toPanel(),
                'first_at' => $chats->min('created_at')->toIso8601String(),
                'messages' => Message::whereIn('conversation_id', $ids)->where('from_me', false)->count(),
                'labels' => $chats->flatMap->labels->unique('id')->sortBy('name')->map->toChip()->values(),
            ],
            'chats' => $chats->map(fn (Conversation $c) => $c->toRow()),
            'history' => $this->history($chats, $tickets, $notes),
            'types' => Ticket::types(),
            'devices' => Device::orderBy('id')->get(['id', 'name', 'color']),
        ]);
    }

    /**
     * What happened with this customer, newest first: when they first wrote to each line,
     * tickets opened and resolved, and the team's notes.
     *
     * @param  Collection<int, Conversation>  $chats
     * @param  Collection<int, Ticket>  $tickets
     * @param  Collection<int, Note>  $notes
     * @return Collection<int, array<string, mixed>>
     */
    private function history(Collection $chats, Collection $tickets, Collection $notes): Collection
    {
        $event = fn (string $kind, $at, int $chat, ?string $by, array $more = []) => [
            'key' => "{$kind}-{$chat}-".($more['id'] ?? 0),
            'kind' => $kind,
            'at' => $at->toIso8601String(),
            'conversation_id' => $chat,
            'by' => $by,
            ...$more,
        ];
        $ticket = fn (Ticket $t) => [...$t->toChip(), 'subject' => $t->subject, 'type' => $t->type];

        return collect()
            ->concat($chats->map(fn (Conversation $c) => $event('wrote', $c->created_at, $c->id, null, ['device_id' => $c->device_id])))
            ->concat($tickets->map(fn (Ticket $t) => $event('opened', $t->created_at, $t->conversation_id, $t->opener?->name, $ticket($t))))
            ->concat($tickets->whereNotNull('resolved_at')->map(fn (Ticket $t) => $event('resolved', $t->resolved_at, $t->conversation_id, $t->resolver?->name, $ticket($t))))
            ->concat($notes->map(fn (Note $n) => $event('note', $n->created_at, $n->conversation_id, $n->user?->name, ['id' => $n->id, 'body' => $n->body])))
            ->sortByDesc('at')->values();
    }

    /** One row per person: who (`person`), when they first and last wrote. */
    private function people(string $view): Builder
    {
        return DB::table('conversations')
            ->where('is_group', false)
            ->whereRaw(self::KEY.' is not null')
            ->groupByRaw(self::KEY)
            ->selectRaw(self::KEY.' as person, min(created_at) as first_at, max(last_message_at) as last_at')
            ->when($view === 'open', fn ($w) => $w->havingRaw("sum(case when status = 'open' then 1 else 0 end) > 0"))
            ->when($view === 'new', fn ($w) => $w->havingRaw('min(created_at) >= ?', [now()->subDays(7)->toDateTimeString()]));
    }

    /**
     * The people a search finds: by the chat's name, their number or address, or what the team wrote about them.
     *
     * @return Collection<int, string>
     */
    private function matching(string $q): Collection
    {
        $like = "%{$q}%";
        $digits = preg_replace('/\D+/', '', $q);
        $number = fn ($w) => $w->when($digits !== '' && strlen($digits) >= 3, fn ($s) => $s->orWhere('phone', 'like', '%'.ltrim($digits, '0').'%'));

        return Conversation::where('is_group', false)
            ->where(fn ($w) => $number($w->where('title', 'like', $like)->orWhere('email', 'like', $like)))
            ->toBase()->selectRaw(self::KEY.' as person')->pluck('person')
            ->concat(Requester::where('name', 'like', $like)->orWhere('company', 'like', $like)->orWhere('note', 'like', $like)
                ->get()->map(fn (Requester $r) => $r->phone ?: $r->email))
            ->filter()->unique()->values();
    }
}
