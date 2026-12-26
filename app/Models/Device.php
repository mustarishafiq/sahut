<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

class Device extends Model
{
    /** The colours a number can take; each conversation is marked with its number's colour. */
    public const COLORS = ['cobalt', 'teal', 'plum', 'ember', 'moss', 'rose', 'lagoon', 'saffron'];

    /** A number linked by QR through the WhatsApp Gateway (unofficial). */
    public const WHATSAPP = 'whatsapp';

    /** An official number on Meta's WhatsApp Cloud API. */
    public const WHATSAPP_CLOUD = 'whatsapp_cloud';

    /** A mailbox. */
    public const EMAIL = 'email';

    protected $attributes = ['channel' => self::WHATSAPP];

    protected $fillable = ['channel', 'external_id', 'config', 'sync_state', 'last_error', 'name', 'color', 'session_id', 'phone', 'wa_name', 'status', 'ticket_rule_id', 'auto_ticket_enabled', 'webhook_secret', 'linked_at', 'offline_since', 'alerted_at', 'checked_at'];

    protected $hidden = ['webhook_secret', 'config', 'sync_state'];

    protected function casts(): array
    {
        return [
            'config' => 'encrypted:array',
            'sync_state' => 'array',
            'auto_ticket_enabled' => 'boolean',
            'linked_at' => 'datetime',
            'offline_since' => 'datetime',
            'alerted_at' => 'datetime',
            'checked_at' => 'datetime',
        ];
    }

    /** Lines that were connected at some point; one never linked is not "down". */
    public function scopeLinked(Builder $query): void
    {
        $query->where(fn ($q) => $q->whereNotNull('phone')->orWhere('channel', '!=', self::WHATSAPP));
    }

    public function isGateway(): bool
    {
        return $this->channel === self::WHATSAPP;
    }

    public function isCloud(): bool
    {
        return $this->channel === self::WHATSAPP_CLOUD;
    }

    public function isEmail(): bool
    {
        return $this->channel === self::EMAIL;
    }

    /** @return BelongsTo<TicketRule, $this> */
    public function ticketRule(): BelongsTo
    {
        return $this->belongsTo(TicketRule::class);
    }

    /** @return HasMany<Conversation, $this> */
    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class);
    }

    /** @return HasManyThrough<Message, Conversation, $this> */
    public function messages(): HasManyThrough
    {
        return $this->hasManyThrough(Message::class, Conversation::class);
    }

    public function toCard(): array
    {
        return [
            'id' => $this->id,
            'channel' => $this->channel,
            'address' => $this->isEmail() ? $this->external_id : null,
            'last_error' => $this->last_error,
            'name' => $this->name,
            'color' => $this->color,
            'phone' => $this->phone,
            'wa_name' => $this->wa_name,
            'status' => $this->status,
            'linked_at' => $this->linked_at?->toIso8601String(),
            'offline_since' => $this->offline_since?->toIso8601String(),
            'ticket_rule_id' => $this->ticket_rule_id,
            'ticket_rule_name' => $this->relationLoaded('ticketRule') ? $this->ticketRule?->name : null,
            'auto_ticket_enabled' => (bool) $this->auto_ticket_enabled,
        ];
    }
}
