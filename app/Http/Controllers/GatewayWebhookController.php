<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Message;
use App\Services\InboundRecorder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\Mime\MimeTypes;

/** Messages the WhatsApp Gateway posts for one number, signed with that number's webhook secret. */
class GatewayWebhookController extends Controller
{
    private const KEEP = ['text', 'image', 'video', 'gif', 'audio', 'document', 'sticker', 'location', 'contact'];

    public function __invoke(Request $request, Device $device, InboundRecorder $recorder): JsonResponse
    {
        // X-Nexus-Signature is what gateways from before the rename send.
        $expected = 'sha256='.hash_hmac('sha256', $request->getContent(), $device->webhook_secret);
        if (! hash_equals($expected, (string) ($request->header('X-Sahut-Signature') ?? $request->header('X-Nexus-Signature')))) {
            return response()->json(['message' => 'Bad signature'], 401);
        }

        $p = $request->json()->all();
        if (($p['event'] ?? null) !== 'message' || isset($p['error']) || empty($p['chatId']) || empty($p['id'])) {
            return response()->json(['ok' => true, 'skipped' => true]);
        }
        if (($p['type'] ?? null) === 'reaction') {
            return $this->react($device, $p);
        }
        $type = (string) ($p['type'] ?? 'unknown');
        if ($type === 'video' && ! empty($p['media']['gif'])) {
            $type = 'gif';
        }
        $text = $p['text'] ?? null;
        if ($type === 'location' && isset($p['location'])) {
            $l = $p['location'];
            $text = trim(($l['name'] ?? '').' '.($l['address'] ?? '')."\nhttps://maps.google.com/?q={$l['latitude']},{$l['longitude']}");
        }
        if (! in_array($type, self::KEEP, true) && blank($text)) {
            return response()->json(['ok' => true, 'skipped' => true]);
        }

        $fromMe = (bool) ($p['fromMe'] ?? false);
        $isGroup = (bool) ($p['isGroup'] ?? false);

        // A chat opened by sending to a phone number has a @s.whatsapp.net id, while WhatsApp may answer
        // from a hidden @lid id: the sender's phone number joins the two into one chat.
        $conversation = Conversation::where('device_id', $device->id)->where('chat_jid', $p['chatId'])->first()
            ?? (! $isGroup && ! empty($p['from'])
                ? Conversation::where('device_id', $device->id)->where('is_group', false)->where('phone', $p['from'])->orderByDesc('last_message_at')->first()
                : null)
            ?? Conversation::create(['device_id' => $device->id, 'chat_jid' => $p['chatId'], 'is_group' => $isGroup]);
        if ($conversation->messages()->where('wa_id', $p['id'])->exists()) {
            return response()->json(['ok' => true, 'duplicate' => true]);
        }
        if ($isGroup && ! empty($p['chatName'])) {
            $conversation->title = $p['chatName'];
        }
        if (! $isGroup && ! $fromMe) {
            $conversation->title = $p['name'] ?: $conversation->title;
            $conversation->phone = $p['from'] ?: $conversation->phone;
        }

        $media = $p['media'] ?? null;
        $path = null;
        if (! empty($media['base64'])) {
            $ext = pathinfo((string) ($media['fileName'] ?? ''), PATHINFO_EXTENSION)
                ?: (MimeTypes::getDefault()->getExtensions((string) ($media['mimetype'] ?? ''))[0] ?? 'bin');
            $path = "media/{$device->id}/".Str::uuid().'.'.$ext;
            // The disk does not throw: a folder the server cannot write to would otherwise leave a path to nothing.
            if (! Storage::disk('local')->put($path, (string) base64_decode($media['base64']))) {
                Log::error('Could not store an incoming file. Check that storage/app/private/media is writable (Settings › System check).', ['path' => $path]);
                $path = null;
            }
        }

        $recorder->record($device, $conversation, [
            'wa_id' => $p['id'],
            'wa_key' => $p['key'] ?? null,
            'from_me' => $fromMe,
            'sender_name' => $fromMe ? null : ($p['name'] ?? null),
            'sender_phone' => $p['from'] ?? null,
            'type' => in_array($type, self::KEEP, true) ? $type : 'text',
            'body' => $text,
            'quoted_text' => $p['quotedText'] ?? null,
            'media_path' => $path,
            'media_mime' => $media['mimetype'] ?? null,
            'media_name' => $media['fileName'] ?? null,
            'media_size' => $media['size'] ?? null,
            'status' => $fromMe ? 'sent' : 'received',
            'sent_at' => ! empty($p['timestamp']) ? Carbon::createFromTimestamp($p['timestamp']) : now(),
        ], $p);

        return response()->json(['ok' => true]);
    }

    /**
     * A reaction is put on the message it reacts to (one per person, an empty one takes it back),
     * never saved as a message of its own. A reaction to a message we never saw is dropped.
     */
    private function react(Device $device, array $p): JsonResponse
    {
        $target = empty($p['reaction']['id']) ? null : Message::whereHas('conversation', fn ($q) => $q->where('device_id', $device->id)->where('chat_jid', $p['chatId']))
            ->where('wa_id', $p['reaction']['id'])->first()
            // A chat joined by phone number (see above) keeps the id it started with.
            ?? Message::whereHas('conversation', fn ($q) => $q->where('device_id', $device->id))->where('wa_id', $p['reaction']['id'])->first();
        if (! $target) {
            return response()->json(['ok' => true, 'skipped' => true]);
        }

        $who = ! empty($p['fromMe']) ? 'me' : (string) ($p['from'] ?: ($p['senderId'] ?? 'them'));
        $reactions = $target->reactions ?? [];
        $emoji = trim((string) ($p['reaction']['emoji'] ?? ''));
        if ($emoji === '') {
            unset($reactions[$who]);
        } else {
            $reactions[$who] = ['emoji' => $emoji, 'name' => ! empty($p['fromMe']) ? null : ($p['name'] ?? null)];
        }
        $target->update(['reactions' => $reactions ?: null]);

        return response()->json(['ok' => true]);
    }
}
