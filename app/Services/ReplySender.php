<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\Email\EmailSender;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Sends a reply in a conversation through the number it came in on, and saves it.
 * Used by the Inbox, the API and the AI gateway alike. Never retried on its own: a timeout may still have been delivered.
 */
class ReplySender
{
    public function __construct(private WhatsAppGateway $gateway, private VoiceNote $voiceNote, private WhatsAppCloud $cloud, private EmailSender $email) {}

    /**
     * @param  'app'|'api'|'ai'  $via  where the reply was written
     * @param  Message|null  $quote  a message of this chat the reply answers, shown quoted above it in WhatsApp
     * @param  bool  $voice  the file is a recording made in the reply box: sent as a voice note, not an audio file
     *
     * @throws GatewayException with a message fit to show a person
     */
    public function send(Conversation $conversation, ?User $user, string $text, ?UploadedFile $file = null, string $via = 'app', ?Message $quote = null, bool $voice = false): Message
    {
        $text = trim($text);
        $device = $conversation->device;
        $mime = (string) $file?->getMimeType();
        $type = $file ? $this->mediaType($mime) : 'text';
        // WhatsApp draws the quote from the message we hand it, so the text is enough; the key says which one.
        $quoted = $quote?->wa_key ? ['key' => $quote->wa_key, 'message' => ['conversation' => $quote->preview()]] : null;

        $bytes = $file?->get();
        $name = $file?->getClientOriginalName();
        $ext = $file ? ($file->extension() ?: 'bin') : null;
        $ptt = false;

        // A recording plays as a voice note only as Ogg Opus; browsers other than Firefox record WebM or MP4.
        // A WebM or MP4 recording holds only sound, though the server may see it as video.
        if ($file && $voice && ! $device->isEmail() && in_array($type, ['audio', 'video'], true)) {
            $type = 'audio';
            $mime = str_replace('video/', 'audio/', $mime);
            $opus = VoiceNote::isOpus($mime) ? $bytes : $this->voiceNote->toOpus($file->getRealPath());
            if ($opus !== null) {
                [$bytes, $mime, $ext, $ptt] = [$opus, VoiceNote::MIME, 'ogg', true];
                $name = 'Voice note.ogg';
            }
            $text = ''; // a voice note has no caption
        }

        if ($device->isCloud()) {
            $until = $conversation->replyWindowEnds();
            if (! $until || $until->isPast()) {
                throw new GatewayException(WhatsAppCloud::explain(131047, null));
            }
        }

        $sent = match (true) {
            // The public demo only pretends.
            Demo::on() => ['id' => 'DEMO'.Str::upper(Str::random(16))],
            $device->isEmail() => $this->email->send($conversation, $text, $bytes, $name, $mime),
            $device->isCloud() => $file
                ? $this->cloud->sendMedia($conversation, $type, (string) $bytes, $mime, (string) $name, $text ?: null, $quote?->wa_id, $ptt)
                : $this->cloud->sendText($conversation, $text, $quote?->wa_id),
            default => $file
            ? $this->gateway->sendMedia($device->session_id, $conversation->chat_jid, $type, base64_encode((string) $bytes), $mime, (string) $name, $text ?: null, $quoted, $ptt)
                : $this->gateway->sendText($device->session_id, $conversation->chat_jid, $text, $quoted),
        };

        $path = null;
        if ($file) {
            $path = "media/{$device->id}/".Str::uuid().".{$ext}";
            Storage::disk('local')->put($path, (string) $bytes);
        }

        return $this->save($conversation, $user, [
            'wa_id' => $sent['id'] ?? null,
            'email' => $sent['email'] ?? null,
            'wa_key' => $sent['key'] ?? null,
            'via' => $via,
            'type' => $type,
            'body' => $text ?: null,
            'quoted_text' => $quoted ? $quote->preview() : null,
            'media_path' => $path,
            'media_mime' => $file ? $mime : null,
            'media_name' => $name,
            'media_size' => $file ? strlen((string) $bytes) : null,
            'status' => 'sent',
            'sent_at' => ! empty($sent['timestamp']) ? Carbon::createFromTimestamp($sent['timestamp']) : now(),
        ]);

    }

    /**
     * Send an approved template on an official line: the only way to write when 24 hours have passed.
     *
     * @param  list<string>  $values
     *
     * @throws GatewayException
     */
    public function sendTemplate(Conversation $conversation, ?User $user, array $template, array $values): Message
    {
        $sent = $this->cloud->sendTemplate($conversation, $template, $values);
        $fill = array_combine($template['fields'], $values);

        return $this->save($conversation, $user, [
            'wa_id' => $sent['id'],
            'wa_key' => $sent['key'],
            'via' => 'app',
            'type' => 'text',
            'body' => preg_replace_callback('/\{\{\s*(\w+)\s*\}\}/', fn ($m) => $fill[$m[1]] ?? $m[0], $template['body']),
            'status' => 'sent',
            'sent_at' => now(),
        ]);
    }

    /** Save what went out, and move the chat along. */
    private function save(Conversation $conversation, ?User $user, array $attributes): Message
    {
        $message = $conversation->messages()->create(['from_me' => true, 'user_id' => $user?->id, ...$attributes]);

        $conversation->update([
            'last_message_at' => $message->sent_at,
            'last_message_preview' => $message->preview(),
            'last_message_from_me' => true,
            'assigned_user_id' => $conversation->assigned_user_id ?? $user?->id,
        ]);

        return $message;
    }

    private function mediaType(string $mime): string
    {
        return match (true) {
            str_starts_with($mime, 'image/') && $mime !== 'image/svg+xml' => 'image',
            str_starts_with($mime, 'video/') => 'video',
            str_starts_with($mime, 'audio/'), $mime === 'application/ogg' => 'audio',
            default => 'document',
        };
    }
}
