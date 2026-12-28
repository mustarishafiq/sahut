<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Work raised in a chat: open, waiting on the customer, or resolved. */
class Ticket extends Model
{
    public const STATUSES = ['open', 'waiting', 'resolved'];

    public const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

    /** What the request is about. Keys are stored; the words are shown. */
    public const TYPES = [
        'order' => 'Order',
        'delivery' => 'Delivery',
        'payment' => 'Payment',
        'complaint' => 'Complaint',
        'other' => 'Other',
    ];

    protected $fillable = ['conversation_id', 'subject', 'status', 'priority', 'type', 'opened_by', 'ticket_rule_id', 'matched_keyword', 'resolved_by', 'first_response_at', 'resolved_at'];

    protected function casts(): array
    {
        return ['first_response_at' => 'datetime', 'resolved_at' => 'datetime'];
    }

    /** @return BelongsTo<Conversation, $this> */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /** @return BelongsTo<User, $this> */
    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    /** @return BelongsTo<User, $this> */
    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    /** @return BelongsTo<TicketRule, $this> */
    public function rule(): BelongsTo
    {
        return $this->belongsTo(TicketRule::class, 'ticket_rule_id');
    }

    /** Open or waiting. */
    public function scopeUnresolved(Builder $query): void
    {
        $query->where('status', '!=', 'resolved');
    }

    public function resolve(?int $userId): void
    {
        if ($this->status !== 'resolved') {
            $this->update(['status' => 'resolved', 'resolved_at' => now(), 'resolved_by' => $userId]);
        }
    }

    /**
     * The sender's other tickets that opened on their own and that nobody has answered or finished:
     * the ones safe to clear together with this one.
     *
     * @return Builder<Ticket>
     */
    public function untouchedSiblings(): Builder
    {
        return self::query()
            ->where('status', '!=', 'resolved')
            ->whereKeyNot($this->id)
            ->whereNotNull('ticket_rule_id')
            ->whereNull('first_response_at')
            ->whereIn('conversation_id', TicketBlock::chatsOf($this->conversation)->select('id'));
    }

    /**
     * The types with their names in the reader's language.
     *
     * @return array<string, string>
     */
    public static function types(): array
    {
        return array_map(fn (string $name) => (string) __($name), self::TYPES);
    }

    /** The short form for chips and list rows. */
    public function toChip(): array
    {
        return ['id' => $this->id, 'status' => $this->status, 'priority' => $this->priority];
    }

    public function toItem(): array
    {
        return [
            ...$this->toChip(),
            'subject' => $this->subject,
            'type' => $this->type,
            'opened_at' => $this->created_at->toIso8601String(),
            'opened_by' => $this->opener?->name,
            'auto' => $this->ticket_rule_id !== null,
            'rule_name' => $this->relationLoaded('rule') ? $this->rule?->name : null,
            'matched_keyword' => $this->matched_keyword,
            'first_response_at' => $this->first_response_at?->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
            'resolved_by' => $this->resolver?->name,
        ];
    }
}
