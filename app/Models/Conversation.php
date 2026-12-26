<?php

namespace App\Models;

use App\Services\Email\EmailSender;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Str;

class Conversation extends Model
{
    /** The customer's picture, set by Requester::addPhotos(). */
    public ?string $photo = null;

    protected $fillable = ['device_id', 'chat_jid', 'title', 'phone', 'email', 'subject', 'wa_user_id', 'is_group', 'status', 'assigned_user_id', 'unread_count', 'last_message_at', 'last_message_preview', 'last_message_from_me'];

    protected function casts(): array
    {
        return [
            'is_group' => 'boolean',
            'last_message_from_me' => 'boolean',
            'last_message_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Device, $this> */
    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    /** @return BelongsTo<User, $this> */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }

    /** @return HasMany<Message, $this> */
    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    /** @return BelongsToMany<Label, $this> */
    public function labels(): BelongsToMany
    {
        return $this->belongsToMany(Label::class)->orderBy('name');
    }

    /** @return HasMany<Ticket, $this> */
    public function tickets(): HasMany
    {
        return $this->hasMany(Ticket::class);
    }

    /**
     * The ticket being worked on in this chat (open or waiting), if any.
     *
     * @return HasOne<Ticket, $this>
     */
    public function openTicket(): HasOne
    {
        return $this->hasOne(Ticket::class)->ofMany(['id' => 'max'], fn ($q) => $q->where('status', '!=', 'resolved'));
    }

    /**
     * Staff-only notes; never sent to WhatsApp.
     *
     * @return HasMany<Note, $this>
     */
    public function notes(): HasMany
    {
        return $this->hasMany(Note::class);
    }

    /** A WhatsApp group id, as in 120363012345678901@g.us (older groups: 60123456789-1612345678@g.us). */
    public static function isGroupId(string $value): bool
    {
        return (bool) preg_match('/^\d+(-\d+)?@g\.us$/', $value);
    }

    public function displayName(): string
    {
        if ($this->title) {
            return $this->title;
        }

        return $this->phone ? '+'.$this->phone : ($this->email ? Str::before($this->email, '@') : ($this->is_group ? 'Group' : 'No name'));
    }

    /**
     * Until when an official WhatsApp line may answer freely: 24 hours after the customer's last message.
     * Null when they never wrote; other channels have no such limit.
     */
    public function replyWindowEnds(): ?CarbonInterface
    {
        return $this->messages()->where('from_me', false)->latest('sent_at')->first()?->sent_at->copy()->addDay();
    }

    /** What the reply box must know about this chat's channel. */
    public function replyInfo(): array
    {
        return [
            'reply_until' => $this->device->isCloud() ? ($this->replyWindowEnds() ?? $this->created_at)->toIso8601String() : null,
            'reply_to' => $this->device->isEmail() ? EmailSender::recipients($this) : null,
        ];
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'device_id' => $this->device_id,
            'name' => $this->displayName(),
            'photo' => $this->photo,
            'phone' => $this->phone,
            'email' => $this->email,
            'subject' => $this->subject,
            'is_group' => $this->is_group,
            'group_id' => $this->is_group ? $this->chat_jid : null,
            'status' => $this->status,
            'unread' => $this->unread_count,
            'assignee' => $this->assignee ? ['id' => $this->assignee->id, 'name' => $this->assignee->name] : null,
            'last_at' => $this->last_message_at?->toIso8601String(),
            'preview' => $this->last_message_preview,
            'preview_from_me' => $this->last_message_from_me,
            'labels' => $this->relationLoaded('labels') ? $this->labels->map->toChip()->values() : [],
            'ticket' => $this->relationLoaded('openTicket') ? $this->openTicket?->toChip() : null,
        ];
    }

    /**
     * Open chats where the customer wrote last, with when they began to wait (`waiting_since`): their first
     * message after our last one. Groups are left out, as nobody there waits for one answer.
     *
     * @return Builder<self>
     */
    public static function waitingForReply(): Builder
    {
        return self::query()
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
