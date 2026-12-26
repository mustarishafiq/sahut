<?php

namespace App\Services;

use App\Models\Device;
use App\Models\Ticket;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The numbers behind the Reports page for one period, optionally one line.
 * Reply times are worked out per customer turn: from the first message a customer sends
 * after the team last spoke (or ever), to the team's next message. Group chats are left out.
 */
class Reports
{
    public const PERIODS = ['today' => 'Today', '7d' => 'Last 7 days', '30d' => 'Last 30 days'];

    /** @var Collection<int, array{start: CarbonImmutable, minutes: ?float, user_id: ?int, device_id: int}>|null */
    private ?Collection $turns = null;

    public function __construct(
        public readonly CarbonImmutable $from,
        public readonly CarbonImmutable $to,
        public readonly ?int $line = null,
    ) {}

    public static function for(string $period, ?int $line = null, ?CarbonImmutable $now = null): self
    {
        $now = ($now ?? CarbonImmutable::now())->setTimezone(config('reports.timezone'));
        $from = match ($period) {
            '7d' => $now->startOfDay()->subDays(6),
            '30d' => $now->startOfDay()->subDays(29),
            default => $now->startOfDay(),
        };

        return new self($from->utc(), $now->utc(), $line);
    }

    /** The same stretch of time just before this one. */
    public function previous(): self
    {
        $length = $this->from->diffInSeconds($this->to);

        return new self($this->from->subSeconds($length), $this->from, $this->line);
    }

    public function summary(): array
    {
        $turns = $this->turns();
        $answered = $turns->whereNotNull('minutes');
        $target = config('reports.reply_target_minutes');

        return [
            'received' => $this->messages()->where('from_me', false)->count(),
            'sent' => $this->messages()->where('from_me', true)->count(),
            'new_chats' => DB::table('conversations')->whereBetween('created_at', [$this->from, $this->to])
                ->when($this->line, fn ($q) => $q->where('device_id', $this->line))->count(),
            'first_reply' => self::median($answered->pluck('minutes')),
            'within_target' => $turns->isEmpty() ? null : (int) round(100 * $answered->where('minutes', '<=', $target)->count() / $turns->count()),
            'waiting' => $turns->whereNull('minutes')->count(),
            'tickets_opened' => $this->tickets()->whereBetween('tickets.created_at', [$this->from, $this->to])->count(),
            'tickets_resolved' => $this->tickets()->whereBetween('resolved_at', [$this->from, $this->to])->count(),
        ];
    }

    public function tickets(): Builder
    {
        return Ticket::query()->when($this->line, fn ($q) => $q->whereHas('conversation', fn ($c) => $c->where('device_id', $this->line)));
    }

    /** Opened and resolved tickets, how long they took, by type and priority. */
    public function ticketReport(): array
    {
        $opened = $this->tickets()->whereBetween('tickets.created_at', [$this->from, $this->to])->get();
        $resolved = $this->tickets()->whereBetween('resolved_at', [$this->from, $this->to])->get();
        $took = fn (Collection $ts) => self::median($ts->map(fn (Ticket $t) => $t->created_at->diffInSeconds($t->resolved_at) / 60));

        return [
            'in_hand' => $this->tickets()->unresolved()->count(),
            'resolution' => $took($resolved),
            'first_response' => self::median($opened->whereNotNull('first_response_at')->map(fn (Ticket $t) => $t->created_at->diffInSeconds($t->first_response_at) / 60)),
            'by_type' => collect([...array_keys(Ticket::TYPES), null])->map(fn ($type) => [
                'type' => $type,
                'opened' => $opened->where('type', $type)->count(),
                'resolved' => $resolved->where('type', $type)->count(),
                'resolution' => $took($resolved->where('type', $type)),
            ])->filter(fn ($r) => $r['opened'] + $r['resolved'] > 0)->values(),
            'by_priority' => collect(array_reverse(Ticket::PRIORITIES))->mapWithKeys(fn ($p) => [$p => $opened->where('priority', $p)->count()]),
        ];
    }

    /** Each staff member who did anything in the period. */
    public function team(): Collection
    {
        $turns = $this->turns()->whereNotNull('user_id')->groupBy('user_id');
        $replies = $this->messages()->where('from_me', true)->whereNotNull('messages.user_id')
            ->groupBy('messages.user_id')->pluck(DB::raw('count(*)'), 'messages.user_id');
        $resolved = $this->tickets()->whereBetween('resolved_at', [$this->from, $this->to])->whereNotNull('resolved_by')
            ->groupBy('resolved_by')->pluck(DB::raw('count(*)'), 'resolved_by');
        $notes = DB::table('notes')->join('conversations', 'conversations.id', '=', 'notes.conversation_id')
            ->whereBetween('notes.created_at', [$this->from, $this->to])
            ->when($this->line, fn ($q) => $q->where('conversations.device_id', $this->line))
            ->groupBy('notes.user_id')->pluck(DB::raw('count(*)'), 'notes.user_id');
        $assigned = DB::table('conversations')->where('status', 'open')->whereNotNull('assigned_user_id')
            ->when($this->line, fn ($q) => $q->where('device_id', $this->line))
            ->groupBy('assigned_user_id')->pluck(DB::raw('count(*)'), 'assigned_user_id');

        return User::orderBy('name')->get(['id', 'name'])->map(fn (User $u) => [
            'id' => $u->id,
            'name' => $u->name,
            'replies' => (int) ($replies[$u->id] ?? 0),
            'first_reply' => self::median(($turns[$u->id] ?? collect())->pluck('minutes')),
            'resolved' => (int) ($resolved[$u->id] ?? 0),
            'notes' => (int) ($notes[$u->id] ?? 0),
            'assigned' => (int) ($assigned[$u->id] ?? 0),
        ])->filter(fn ($r) => $r['replies'] + $r['resolved'] + $r['notes'] + $r['assigned'] > 0)->values();
    }

    /** Each line: what came in, what went out, how fast. */
    public function lines(): Collection
    {
        $counts = $this->messages()->select('conversations.device_id', 'messages.from_me', DB::raw('count(*) as n'))
            ->groupBy('conversations.device_id', 'messages.from_me')->get();
        $turns = $this->turns()->groupBy('device_id');

        return Device::orderBy('name')->when($this->line, fn ($q) => $q->whereKey($this->line))->get(['id', 'name', 'color'])
            ->map(fn (Device $d) => [
                'id' => $d->id,
                'name' => $d->name,
                'color' => $d->color,
                'received' => (int) $counts->where('device_id', $d->id)->where('from_me', false)->sum('n'),
                'sent' => (int) $counts->where('device_id', $d->id)->where('from_me', true)->sum('n'),
                'first_reply' => self::median(($turns[$d->id] ?? collect())->whereNotNull('minutes')->pluck('minutes')),
                'waiting' => ($turns[$d->id] ?? collect())->whereNull('minutes')->count(),
            ]);
    }

    /**
     * The period step by step: hours for today, days otherwise (report time zone). Each step has
     * messages in, replies sent, and the median first reply of the customer turns that began in it.
     *
     * @return list<array{at: string, received: int, sent: int, first_reply: ?float}>
     */
    public function timeline(): array
    {
        $tz = config('reports.timezone');
        $from = $this->from->setTimezone($tz);
        $to = $this->to->setTimezone($tz);
        $hourly = $from->diffInHours($to) <= 24;
        $key = fn (CarbonImmutable $at) => $hourly ? $at->startOfHour()->format('Y-m-d H') : $at->format('Y-m-d');

        $steps = [];
        for ($at = $from; $at->lt($to); $at = $hourly ? $at->addHour() : $at->addDay()) {
            $steps[$key($at)] = ['at' => $at->toIso8601String(), 'received' => 0, 'sent' => 0, 'first_reply' => null];
        }

        $this->messages()->orderBy('messages.id')->select('messages.sent_at', 'messages.from_me')->lazy()
            ->each(function ($m) use (&$steps, $key, $tz) {
                $k = $key(CarbonImmutable::parse($m->sent_at, 'UTC')->setTimezone($tz));
                if (isset($steps[$k])) {
                    $steps[$k][$m->from_me ? 'sent' : 'received']++;
                }
            });

        $this->turns()->whereNotNull('minutes')
            ->groupBy(fn ($t) => $key($t['start']->setTimezone($tz)))
            ->each(function (Collection $turns, string $k) use (&$steps) {
                if (isset($steps[$k])) {
                    $steps[$k]['first_reply'] = self::median($turns->pluck('minutes'));
                }
            });

        return array_values($steps);
    }

    /**
     * Messages in by hour of day (report time zone), 0 to 23.
     *
     * @return list<int>
     */
    public function hours(): array
    {
        $tz = config('reports.timezone');
        $hours = array_fill(0, 24, 0);
        $this->messages()->where('from_me', false)->pluck('messages.sent_at')
            ->each(function ($at) use (&$hours, $tz) {
                $hours[CarbonImmutable::parse($at, 'UTC')->setTimezone($tz)->hour]++;
            });

        return $hours;
    }

    /** The hour of day (report time zone) when most messages came in, and how many. */
    public function busiestHour(): ?array
    {
        $tz = config('reports.timezone');
        $hours = $this->messages()->where('from_me', false)->pluck('messages.sent_at')
            ->countBy(fn ($at) => CarbonImmutable::parse($at, 'UTC')->setTimezone($tz)->hour)
            ->sortDesc();

        return $hours->isEmpty() ? null : ['hour' => $hours->keys()->first(), 'received' => $hours->first()];
    }

    private function messages(): \Illuminate\Database\Query\Builder
    {
        return DB::table('messages')->join('conversations', 'conversations.id', '=', 'messages.conversation_id')
            ->whereBetween('messages.sent_at', [$this->from, $this->to])
            ->when($this->line, fn ($q) => $q->where('conversations.device_id', $this->line));
    }

    /**
     * Customer turns that began in the period: when, how many minutes until the team answered
     * (null while unanswered), who answered, on which line.
     */
    private function turns(): Collection
    {
        if ($this->turns !== null) {
            return $this->turns;
        }

        $turns = collect();
        // A turn can begin just before the period; look back a day for the message before it.
        DB::table('messages')->join('conversations', 'conversations.id', '=', 'messages.conversation_id')
            ->where('conversations.is_group', false)
            ->whereBetween('messages.sent_at', [$this->from->subDay(), $this->to])
            ->when($this->line, fn ($q) => $q->where('conversations.device_id', $this->line))
            ->where('messages.status', '!=', 'failed')
            ->orderBy('messages.conversation_id')->orderBy('messages.sent_at')->orderBy('messages.id')
            ->select('messages.conversation_id', 'messages.from_me', 'messages.user_id', 'messages.sent_at', 'conversations.device_id')
            ->lazy()
            ->groupBy('conversation_id')
            ->each(function (Collection $messages) use ($turns) {
                $start = null;
                $prevFromMe = null;
                foreach ($messages as $m) {
                    $at = CarbonImmutable::parse($m->sent_at, 'UTC');
                    if (! $m->from_me && $start === null && $prevFromMe !== false) {
                        $start = $at;
                    } elseif ($m->from_me && $start !== null) {
                        if ($start->gte($this->from)) {
                            $turns->push(['start' => $start, 'minutes' => $start->diffInSeconds($at) / 60, 'user_id' => $m->user_id, 'device_id' => $m->device_id]);
                        }
                        $start = null;
                    }
                    $prevFromMe = (bool) $m->from_me;
                }
                if ($start !== null && $start->gte($this->from)) {
                    $turns->push(['start' => $start, 'minutes' => null, 'user_id' => null, 'device_id' => $messages->first()->device_id]);
                }
            });

        return $this->turns = $turns;
    }

    /** The middle value, in minutes rounded to one place; null when there is nothing. */
    public static function median(Collection $values): ?float
    {
        $v = $values->filter(fn ($x) => $x !== null)->sort()->values();
        if ($v->isEmpty()) {
            return null;
        }
        $mid = intdiv($v->count(), 2);

        return round($v->count() % 2 ? $v[$mid] : ($v[$mid - 1] + $v[$mid]) / 2, 1);
    }
}
