<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A helpdesk ticket raised in a chat: open, waiting on the requester, or resolved. */
class Ticket extends Model
{
    public const STATUSES = ['open', 'waiting', 'resolved'];

    public const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

    /** What the request is about. Keys are stored; the words are shown. */
    public const TYPES = [
        'hardware' => 'Hardware',
        'software' => 'Software',
        'network' => 'Network',
        'access' => 'Account and access',
        'printer' => 'Printer',
        'other' => 'Other',
    ];

    protected $fillable = ['conversation_id', 'subject', 'status', 'priority', 'type', 'opened_by', 'ticket_rule_id', 'matched_keyword', 'resolved_by', 'first_response_at', 'resolved_at'];

    protected function casts(): array
    {
        return ['first_response_at' => 'datetime', 'resolved_at' => 'datetime'];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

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
