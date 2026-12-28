<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/** A sender whose messages never open a ticket on their own, on any line. Staff can still open one by hand. */
class TicketBlock extends Model
{
    protected $fillable = ['sender', 'name', 'blocked_by'];

    /** @return BelongsTo<User, $this> */
    public function blocker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'blocked_by');
    }

    /** What a chat's sender is blocked by: phone number, email address, or the chat itself (groups, hidden numbers). */
    public static function senderOf(Conversation $conversation): string
    {
        return Str::lower($conversation->is_group
            ? $conversation->chat_jid
            : ($conversation->phone ?: $conversation->email ?: $conversation->chat_jid));
    }

    public static function covers(Conversation $conversation): bool
    {
        return self::where('sender', self::senderOf($conversation))->exists();
    }

    public static function add(Conversation $conversation, int $userId): void
    {
        self::firstOrCreate(
            ['sender' => self::senderOf($conversation)],
            ['name' => Str::limit($conversation->displayName(), 180), 'blocked_by' => $userId],
        );
    }

    /**
     * Every chat with the same sender, on any line.
     *
     * @return Builder<Conversation>
     */
    public static function chatsOf(Conversation $conversation): Builder
    {
        $chats = Conversation::query();

        return match (true) {
            ! $conversation->is_group && filled($conversation->phone) => $chats->where('is_group', false)->where('phone', $conversation->phone),
            ! $conversation->is_group && filled($conversation->email) => $chats->where('is_group', false)->whereRaw('lower(email) = ?', [Str::lower($conversation->email)]),
            default => $chats->where('chat_jid', $conversation->chat_jid),
        };
    }

    /** @return array<string, mixed> */
    public function toItem(): array
    {
        return [
            'id' => $this->id,
            'sender' => $this->sender,
            'name' => $this->name,
            'blocked_at' => $this->created_at->toIso8601String(),
            'blocked_by' => $this->blocker?->name,
        ];
    }
}
