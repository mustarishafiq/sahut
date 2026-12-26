<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\HeaderUtils;
use Symfony\Component\HttpFoundation\StreamedResponse;

class Message extends Model
{
    protected $fillable = ['conversation_id', 'wa_id', 'from_me', 'user_id', 'sender_name', 'sender_phone', 'type', 'body', 'quoted_text', 'media_path', 'media_mime', 'media_name', 'media_size', 'wa_key', 'reactions', 'via', 'email', 'status', 'error', 'sent_at'];

    protected function casts(): array
    {
        return [
            'from_me' => 'boolean',
            'wa_key' => 'array',
            'reactions' => 'array',
            'email' => 'array',
            'sent_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // The first message staff send after a ticket opens is its first response.
        static::created(function (Message $message) {
            if ($message->from_me) {
                Ticket::where('conversation_id', $message->conversation_id)->where('status', '!=', 'resolved')
                    ->whereNull('first_response_at')->update(['first_response_at' => $message->sent_at ?? now()]);
            }
        });
    }

    /** @return BelongsTo<Conversation, $this> */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Short text for the conversation list. */
    public function preview(): string
    {
        $labels = ['image' => 'Photo', 'video' => 'Video', 'gif' => 'GIF', 'audio' => 'Audio', 'document' => 'Document', 'sticker' => 'Sticker', 'location' => 'Location', 'contact' => 'Contact', 'reaction' => 'Reaction'];
        $text = trim((string) $this->body);
        $label = $labels[$this->type] ?? null;

        return mb_strimwidth($label && $text ? "$label: $text" : ($text ?: ($label ?? 'Message')), 0, 120, '…');
    }

    /** Who wrote a reply we sent: the staff member, the AI assistant (the AI gateway), or another app on the same number. */
    public function senderLabel(): ?string
    {
        return $this->user?->name ?? match ($this->via) {
            'ai' => 'AI assistant',
            'other' => 'Another app',
            default => null,
        };
    }

    /** Whether this message's file is on disk and can be served. */
    public function hasStoredFile(): bool
    {
        return $this->media_path !== null && Storage::disk('local')->exists($this->media_path);
    }

    /**
     * The stored file as a response, shown in the browser (inline) or saved (attachment).
     * Read and echoed in chunks with nothing but fopen/fread: hosts often disable fpassthru (Laravel's
     * Storage::response()) or ignore_user_abort and connection_aborted (Symfony's BinaryFileResponse).
     */
    public function fileResponse(string $disposition = HeaderUtils::DISPOSITION_INLINE): StreamedResponse
    {
        $path = Storage::disk('local')->path((string) $this->media_path);
        $name = str_replace(['/', '\\'], '-', $this->media_name ?: basename($path));
        $fallback = (string) preg_replace('/[^\x20-\x7e]|%/', '_', Str::ascii($name));
        $size = @filesize($path);
        $mime = strtolower(trim(explode(';', $this->media_mime ?? '')[0]));
        // Senders choose the type: a web page or SVG opened from here would run as Sahut, so those only download.
        if ($mime === 'image/svg+xml' || ! preg_match('#^(image|audio|video)/|^application/(pdf|ogg)$|^text/plain$#', $mime)) {
            $disposition = HeaderUtils::DISPOSITION_ATTACHMENT;
        }

        return new StreamedResponse(function () use ($path) {
            $file = fopen($path, 'rb');
            if ($file === false) {
                return;
            }
            while (! feof($file)) {
                $chunk = fread($file, 65536);
                if ($chunk === false || $chunk === '') {
                    break;
                }
                echo $chunk;
            }
            fclose($file);
        }, 200, array_filter([
            'Content-Type' => $this->media_mime ?? 'application/octet-stream',
            'Content-Length' => $size === false ? null : (string) $size,
            'Content-Disposition' => HeaderUtils::makeDisposition($disposition, $name, $fallback),
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=604800',
        ]));
    }

    public function toBubble(): array
    {
        return [
            'id' => $this->id,
            'from_me' => $this->from_me,
            'type' => $this->type,
            'body' => $this->body,
            'quoted' => $this->quoted_text,
            'sender' => $this->from_me ? $this->senderLabel() : $this->sender_name,
            'via' => $this->via,
            'media' => $this->media_path ? [
                'url' => route('media.show', $this),
                'mime' => $this->media_mime,
                'name' => $this->media_name,
                'size' => $this->media_size,
            ] : ($this->media_mime ? ['url' => null, 'mime' => $this->media_mime, 'name' => $this->media_name, 'size' => $this->media_size] : null),
            'reactions' => array_values(array_map(fn (array $r, string $who) => ['emoji' => $r['emoji'], 'by' => $who === 'me' ? 'You' : ($r['name'] ?? null)], $this->reactions ?? [], array_keys($this->reactions ?? []))),
            // Only a message WhatsApp gave us a key for can be quoted in a reply.
            'quotable' => $this->wa_key !== null,
            'email' => $this->email ? [
                'from' => $this->email['from'] ?? null,
                'to' => $this->email['to'] ?? [],
                'cc' => $this->email['cc'] ?? [],
                'subject' => $this->email['subject'] ?? null,
                'history' => $this->email['history'] ?? null,
            ] : null,
            'status' => $this->status,
            'error' => $this->error,
            'at' => $this->sent_at->toIso8601String(),
        ];
    }
}
