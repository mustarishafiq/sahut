<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Message;
use App\Models\Note;
use App\Models\Requester;
use App\Models\Ticket;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Inertia\Inertia;
use Inertia\Response;

/** The shop as it happens: a wall of the chats going on now, those waiting for an answer first. */
class LiveController extends Controller
{
    /** Answered chats stay on the wall this long after the last message. */
    private const HOURS = 3;

    private const TILES = 40;

    /** Messages shown in a tile. */
    private const MESSAGES = 2;

    public function __invoke(): Response
    {
        $target = (int) config('reports.reply_target_minutes');
        $waiting = Conversation::waitingForReply()->orderBy('waiting_since')->get();
        $since = $waiting->toBase()->mapWithKeys(fn (Conversation $c) => [$c->id => CarbonImmutable::parse($c->getAttribute('waiting_since'), 'UTC')]);
        $others = Conversation::whereNotIn('id', $waiting->modelKeys())->where('last_message_at', '>=', now()->subHours(self::HOURS))
            ->latest('last_message_at')->limit(self::TILES)->get();
        $chats = $waiting->concat($others)->take(self::TILES);
        $chats->load(['assignee:id,name', 'messages' => fn ($m) => $m->with('user:id,name')->latest('sent_at')->latest('id')->limit(self::MESSAGES)]);
        Requester::addPhotos($chats);
        $replied = Message::where('from_me', true)->whereNotNull('user_id')->where('sent_at', '>=', now()->subDay())
            ->selectRaw('user_id, max(sent_at) as at')->groupBy('user_id')->pluck('at', 'user_id');

        return Inertia::render('live', [
            'now' => now()->toIso8601String(),
            'pulse' => $this->version(),
            'target' => $target,
            'counts' => [
                'waiting' => $waiting->count(),
                'late' => $since->filter(fn (CarbonImmutable $at) => $at->lt(now()->subMinutes($target)))->count(),
                'talking' => $others->count(),
            ],
            'chats' => $chats->toBase()->map(fn (Conversation $c) => [
                'id' => $c->id,
                'device_id' => $c->device_id,
                'name' => $c->displayName(),
                'photo' => $c->photo,
                'is_group' => $c->is_group,
                'since' => isset($since[$c->id]) ? $since[$c->id]->toIso8601String() : null,
                'last_at' => $c->last_message_at ? CarbonImmutable::parse($c->last_message_at)->toIso8601String() : null,
                'assignee' => $c->assignee ? ['id' => $c->assignee->id, 'name' => $c->assignee->name] : null,
                'messages' => $c->messages->toBase()->reverse()->values()->map(fn (Message $m) => [
                    'id' => $m->id,
                    'mine' => $m->from_me,
                    'text' => $m->preview(),
                    'failed' => $m->status === 'failed',
                ]),
            ])->values(),
            'team' => User::orderBy('name')->get(['id', 'name'])->toBase()->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'waiting' => $waiting->where('assigned_user_id', $u->id)->count(),
                'replied_at' => isset($replied[$u->id]) ? CarbonImmutable::parse($replied[$u->id], 'UTC')->toIso8601String() : null,
            ])->sortByDesc('replied_at')->values(),
            'lines' => Device::orderBy('id')->get(['id', 'name', 'color']),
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
}
