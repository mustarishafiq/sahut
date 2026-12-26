<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Collection;

/** A customer: someone who has written to us, known by their phone number or email address on every line. */
class Requester extends Model
{
    protected $fillable = ['phone', 'email', 'name', 'company', 'address', 'note', 'photo_path', 'updated_by'];

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    /** Where staff see the picture; a new picture has a new address. */
    public function photoUrl(): ?string
    {
        return $this->photo_path
            ? route('customers.photo', ['requester' => $this->id, 'v' => substr(md5($this->photo_path), 0, 8)], false)
            : null;
    }

    /**
     * Give each chat the picture of the customer in it, in one query.
     *
     * @param  Collection<int, Conversation>  $conversations
     */
    public static function addPhotos(Collection $conversations): void
    {
        $people = $conversations->where('is_group', false);
        $known = self::whereNotNull('photo_path')
            ->where(fn ($w) => $w->whereIn('phone', $people->pluck('phone')->filter()->unique())
                ->orWhereIn('email', $people->pluck('email')->filter()->unique()))
            ->get()
            ->keyBy(fn (self $r) => (string) ($r->phone ?: $r->email));

        foreach ($people as $c) {
            $c->photo = $known->get((string) ($c->phone ?: $c->email))?->photoUrl();
        }
    }

    public function toPanel(): array
    {
        return [
            'name' => $this->name,
            'company' => $this->company,
            'address' => $this->address,
            'note' => $this->note,
            'photo' => $this->photoUrl(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'updated_by' => $this->editor?->name,
        ];
    }

    /** @return array{phone: string}|array{email: string}|null what this chat's person is known by */
    public static function keyFor(Conversation $conversation): ?array
    {
        return match (true) {
            filled($conversation->phone) => ['phone' => $conversation->phone],
            filled($conversation->email) => ['email' => $conversation->email],
            default => null,
        };
    }

    /**
     * Who is asking, for the panel beside the chat: their details, their tickets and their
     * chats on every line, matched by phone number or email address. Group chats have no single requester.
     */
    public static function infoFor(Conversation $conversation): ?array
    {
        if ($conversation->is_group || ! self::keyFor($conversation)) {
            return null;
        }

        $key = self::keyFor($conversation);
        $chats = Conversation::where($key)->where('is_group', false)
            ->get(['id', 'device_id', 'status', 'created_at', 'last_message_at', 'last_message_preview']);
        $tickets = Ticket::whereIn('conversation_id', $chats->pluck('id'));

        return [
            'phone' => $conversation->phone,
            'email' => $conversation->email,
            'profile' => self::with('editor:id,name')->where($key)->first()?->toPanel(),
            'first_seen' => $chats->min('created_at')?->toIso8601String(),
            'ticket_count' => (clone $tickets)->count(),
            'tickets' => $tickets->latest('id')->limit(8)->get()->map(fn (Ticket $t) => [
                ...$t->toChip(),
                'subject' => $t->subject,
                'type' => $t->type,
                'opened_at' => $t->created_at->toIso8601String(),
                'conversation_id' => $t->conversation_id,
            ]),
            'chats' => $chats->where('id', '!=', $conversation->id)->sortByDesc('last_message_at')->values()->map(fn (Conversation $c) => [
                'id' => $c->id,
                'device_id' => $c->device_id,
                'status' => $c->status,
                'last_at' => $c->last_message_at?->toIso8601String(),
                'preview' => $c->last_message_preview,
            ]),
        ];
    }
}
