<?php

namespace App\Services\Email;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Message;
use App\Services\GatewayException;
use App\Services\InboundRecorder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/** Brings new email into the Inbox (email:fetch, every minute): one chat per email thread. */
class EmailFetcher
{
    /** How often one email may fail before it is passed over, so it cannot hold up the rest. */
    private const TRIES = 3;

    public function __construct(private EmailParser $parser, private InboundRecorder $recorder) {}

    public static function mailbox(Device $device): EmailMailbox
    {
        return app(($device->config['provider'] ?? '') === 'microsoft' ? GraphMailbox::class : ImapMailbox::class);
    }

    /** @return array<string, int|string> new emails per mailbox, or what went wrong */
    public function fetchAll(): array
    {
        $report = [];
        foreach (Device::where('channel', Device::EMAIL)->orderBy('id')->get() as $device) {
            try {
                $report[$device->name] = $this->fetch($device);
            } catch (Throwable $e) {
                $e instanceof GatewayException || report($e);
                $message = $e instanceof GatewayException ? $e->getMessage() : 'Something went wrong while reading this mailbox. See the error log.';
                $device->update(['status' => 'error', 'last_error' => mb_strimwidth($message, 0, 480, '…'), 'checked_at' => now()]);
                $report[$device->name] = $message;
            }
        }

        return $report;
    }

    /** @throws GatewayException */
    public function fetch(Device $device): int
    {
        $new = 0;
        foreach (self::mailbox($device)->fetch($device) as $item) {
            if ($item['raw'] !== null) {
                $fails = "email-fails:{$device->id}:".sha1($item['key']);
                try {
                    $new += $this->ingest($device, $item['raw'], $item['oversize']) ? 1 : 0;
                } catch (Throwable $e) {
                    Cache::add($fails, 0, now()->addDay());
                    if (Cache::increment($fails) < self::TRIES) {
                        throw $e; // the place in the mailbox is kept, so the next run tries again
                    }
                    Log::error('An email could not be brought in and was passed over. It is still in the mailbox.', ['line' => $device->id, 'email' => $item['key'], 'error' => $e->getMessage()]);
                }
            }
            $device->update(['sync_state' => $item['state']]);
        }
        $device->update(['status' => 'open', 'last_error' => null, 'checked_at' => now()]);

        return $new;
    }

    /** Save one email; false when it is already here (our own reply coming back, or a second copy). */
    public function ingest(Device $device, string $raw, bool $oversize = false): bool
    {
        $mail = $this->parser->parse($raw);
        $here = fn () => Message::whereHas('conversation', fn ($q) => $q->where('device_id', $device->id));
        $key = EmailParser::key($mail['id']);
        if ($here()->where('wa_id', $key)->exists()) {
            return false;
        }

        // Website forms often write as the mailbox itself and put the visitor in Reply-To.
        $contact = $mail['from'];
        if ($contact === null || ($contact['email'] === $device->external_id && $mail['reply_to'])) {
            $contact = $mail['reply_to'] ?? ['email' => null, 'name' => null];
        }
        $name = $contact['name'] ?: ($contact['email'] ? Str::before($contact['email'], '@') : 'Unknown sender');

        $parent = $mail['references'] === [] ? null
            : $here()->whereIn('wa_id', array_map(EmailParser::key(...), array_slice($mail['references'], 0, 100)))->latest('id')->first();
        $conversation = $parent?->conversation ?? Conversation::firstOrCreate(
            ['device_id' => $device->id, 'chat_jid' => 'mail-'.sha1($mail['id'])],
            ['title' => $name, 'email' => $contact['email'], 'subject' => $mail['subject'], 'is_group' => false],
        );

        $files = [];
        foreach ($mail['files'] as $i => $file) {
            $path = "media/{$device->id}/".Str::uuid().'.'.$file['ext'];
            if (! Storage::disk('local')->put($path, $file['bytes'])) {
                Log::error('Could not store an incoming file. Check that storage/app/private/media is writable (Settings › System check).', ['path' => $path]);
                $path = null;
            }
            $files[] = [
                'wa_id' => EmailParser::key("{$mail['id']}#{$i}"),
                'type' => match (true) {
                    str_starts_with($file['mime'], 'image/') && $file['mime'] !== 'image/svg+xml' => 'image',
                    str_starts_with($file['mime'], 'video/') => 'video',
                    str_starts_with($file['mime'], 'audio/') => 'audio',
                    default => 'document',
                },
                'media_path' => $path, 'media_mime' => $file['mime'], 'media_name' => $file['name'], 'media_size' => strlen($file['bytes']),
            ];
        }

        $date = $mail['date'];
        $common = [
            'from_me' => false, 'sender_name' => $name, 'status' => 'received',
            // The sender sets the date: one from the future or long ago would put the chat in the wrong place.
            'sent_at' => $date && $date->between(now()->subDays(7), now()) ? $date->copy()->setTimezone(config('app.timezone')) : now(),
        ];
        $body = $oversize ? 'This email is too large to show here. Open it in the mailbox.' : $mail['text'];

        // All of the email or none of it, so a second try never finds half.
        $conversation->getConnection()->transaction(function () use ($device, $conversation, $mail, $key, $contact, $common, $body, $files) {
            $this->recorder->record($device, $conversation, [
                ...$common,
                'wa_id' => $key,
                'type' => 'text',
                'body' => $body !== '' ? $body : ($files ? null : '(No text)'),
                'email' => [
                    'id' => $mail['id'], 'references' => array_slice($mail['references'], 0, 30),
                    'from' => $contact['email'], 'reply_to' => $mail['reply_to']['email'] ?? null,
                    'to' => $mail['to'], 'cc' => $mail['cc'], 'subject' => $mail['subject'], 'history' => $mail['history'],
                ],
            ], automatic: $mail['automatic']);
            foreach ($files as $file) {
                $conversation->messages()->create([...$common, ...$file]);
            }
        });

        return true;
    }
}
