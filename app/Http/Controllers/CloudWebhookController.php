<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Message;
use App\Models\Setting;
use App\Services\GatewayException;
use App\Services\InboundRecorder;
use App\Services\WhatsAppCloud;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\Mime\MimeTypes;

/** Messages and delivery news Meta posts for every official WhatsApp line, signed with the Meta app's secret. */
class CloudWebhookController extends Controller
{
    public const VERIFY_TOKEN = 'whatsapp_cloud.verify_token';

    private const MEDIA = ['image', 'video', 'audio', 'document', 'sticker'];

    /** A reply sent elsewhere names its file but not the kind: taken from the message until the file is here. */
    private const ECHO_MIME = ['image' => 'image/jpeg', 'video' => 'video/mp4', 'audio' => 'audio/ogg', 'document' => 'application/octet-stream', 'sticker' => 'image/webp'];

    public function __construct(private InboundRecorder $recorder, private WhatsAppCloud $cloud) {}

    /** The token pasted in Meta's webhook settings; one for all lines, since a Meta app has one webhook. */
    public static function verifyToken(): string
    {
        $token = Setting::get(self::VERIFY_TOKEN);
        if (! $token) {
            Setting::put(self::VERIFY_TOKEN, $token = Str::random(32));
        }

        return $token;
    }

    /** Meta checks the address once, when it is saved there. */
    public function verify(Request $request): Response
    {
        $token = (string) Setting::get(self::VERIFY_TOKEN);
        abort_unless($token !== '' && $request->query('hub_mode') === 'subscribe' && hash_equals($token, (string) $request->query('hub_verify_token')), 403);

        return response((string) $request->query('hub_challenge'))->header('Content-Type', 'text/plain');
    }

    public function receive(Request $request): JsonResponse
    {
        $known = false;
        foreach ((array) $request->json('entry', []) as $entry) {
            foreach ((array) ($entry['changes'] ?? []) as $change) {
                $value = $change['value'] ?? [];
                $id = (string) ($value['metadata']['phone_number_id'] ?? '');
                if (! in_array($change['field'] ?? '', ['messages', 'standby'], true) || $id === '') {
                    continue;
                }
                $device = Device::where('channel', Device::WHATSAPP_CLOUD)->where('external_id', $id)->first();
                if (! $device) {
                    continue; // a number of the same Meta app that is not a line here
                }
                $expected = 'sha256='.hash_hmac('sha256', $request->getContent(), (string) ($device->config['app_secret'] ?? ''));
                if (empty($device->config['app_secret']) || ! hash_equals($expected, (string) $request->header('X-Hub-Signature-256'))) {
                    return response()->json(['message' => 'Bad signature'], 401);
                }
                $known = true;
                // Chats another app on the same number is answering come as "standby", with that app's replies.
                if ($change['field'] === 'standby') {
                    $value = (array) ($value['standby'] ?? []);
                    foreach ((array) ($value['message_echoes'] ?? []) as $echo) {
                        $this->echo($device, $echo);
                    }
                }
                foreach ((array) ($value['messages'] ?? []) as $message) {
                    $this->message($device, $message, (array) ($value['contacts'] ?? []));
                }
                foreach ((array) ($value['statuses'] ?? []) as $status) {
                    $this->status($device, $status);
                }
            }
        }

        return response()->json(['ok' => true, 'skipped' => ! $known]);
    }

    private function message(Device $device, array $m, array $contacts): void
    {
        $phone = preg_replace('/\D+/', '', (string) ($m['from'] ?? '')) ?: null;
        $userId = $m['from_user_id'] ?? null;
        if (empty($m['id']) || (! $phone && ! $userId)) {
            return;
        }
        $contact = collect($contacts)->first(fn ($c) => ($phone && ($c['wa_id'] ?? null) === $phone) || ($userId && ($c['user_id'] ?? null) === $userId)) ?? $contacts[0] ?? [];
        $name = $contact['profile']['name'] ?? $contact['profile']['username'] ?? null;

        if (($m['type'] ?? '') === 'reaction') {
            $this->react($device, $m, $phone ?? $userId, $name);

            return;
        }

        [$type, $text] = $this->content($m);
        if ($type === null) {
            return;
        }

        $conversation = $this->chat($device, $phone, $userId);
        $conversation->fill(['title' => $name ?: $conversation->title, 'phone' => $phone ?: $conversation->phone, 'wa_user_id' => $userId ?: $conversation->wa_user_id]);

        if ($conversation->messages()->where('wa_id', $m['id'])->exists()) {
            return;
        }
        $media = in_array($type, self::MEDIA, true) ? ($m[$type] ?? []) : null;
        $quoted = empty($m['context']['id']) ? null : $conversation->messages()->where('wa_id', $m['context']['id'])->first();

        try {
            $message = $this->recorder->record($device, $conversation, [
                'wa_id' => $m['id'],
                'wa_key' => ['id' => $m['id']],
                'from_me' => false,
                'sender_name' => $name,
                'sender_phone' => $phone,
                'type' => $type,
                'body' => $text,
                'quoted_text' => $quoted?->preview(),
                'media_mime' => $media['mime_type'] ?? null,
                'media_name' => $media['filename'] ?? null,
                'status' => 'received',
                'sent_at' => ! empty($m['timestamp']) ? Carbon::createFromTimestamp((int) $m['timestamp']) : now(),
            ]);
        } catch (UniqueConstraintViolationException) {
            return; // Meta sent it twice at the same moment
        }

        // The message is saved first: a slow or failed download never loses it.
        if (! empty($media['id'])) {
            $this->attach($device, $message, (string) $media['id']);
        }
    }

    /** People with a username may write without their number; Meta's user id then keeps their chat together. */
    private function chat(Device $device, ?string $phone, ?string $userId): Conversation
    {
        $chats = fn () => Conversation::where('device_id', $device->id)->orderByDesc('last_message_at');

        return ($phone ? $chats()->where('phone', $phone)->first() : null)
            ?? ($userId ? $chats()->where('wa_user_id', $userId)->first() : null)
            ?? Conversation::firstOrCreate(
                ['device_id' => $device->id, 'chat_jid' => $phone ? "{$phone}@s.whatsapp.net" : "user:{$userId}"],
                ['is_group' => false, 'phone' => $phone, 'wa_user_id' => $userId],
            );
    }

    /** A reply another app (a bot, another inbox) sent from this number: exactly what it asked Meta to send. */
    private function echo(Device $device, array $echo): void
    {
        $m = (array) ($echo['message'] ?? []);
        $phone = preg_replace('/\D+/', '', (string) ($m['to'] ?? '')) ?: null;
        $userId = $m['recipient'] ?? null;
        $type = (string) ($m['type'] ?? 'text'); // Meta lets a text go without its type
        if (empty($echo['id']) || (! $phone && ! $userId) || isset($m['status'])) {
            return;
        }
        if ($type === 'reaction') {
            $this->react($device, $m, 'me', null);

            return;
        }
        if ($this->find($device, $echo['id'])) {
            return;
        }

        [$type, $text] = match ($type) {
            'template' => ['text', $this->templateText($m, (array) ($echo['template'] ?? []))],
            'interactive' => ['text', $this->interactiveText((array) ($m['interactive'] ?? []))],
            'text', 'image', 'video', 'audio', 'document', 'sticker', 'location', 'contacts' => $this->content([...$m, 'type' => $type]),
            default => ['text', 'Sent something Sahut cannot show.'],
        };
        $media = in_array($type, self::MEDIA, true) ? (array) ($m[$type] ?? []) : null;
        if (! empty($media['link'])) {
            // The file is on someone else's server: show its address, never fetch it from here.
            $text = trim("{$text}\n{$media['link']}");
        }
        $conversation = $this->chat($device, $phone, $userId);
        $quoted = $this->find($device, $m['context']['message_id'] ?? null);

        try {
            $message = $this->recorder->record($device, $conversation, [
                'wa_id' => $echo['id'],
                'wa_key' => ['id' => $echo['id']],
                'from_me' => true,
                'via' => 'other',
                'type' => $type,
                'body' => $text,
                'quoted_text' => $quoted?->preview(),
                'media_mime' => $media === null ? null : self::ECHO_MIME[$type],
                'media_name' => $media['filename'] ?? null,
                'status' => 'sent',
                'sent_at' => ! empty($echo['timestamp']) ? Carbon::createFromTimestamp((int) $echo['timestamp']) : now(),
            ]);
        } catch (UniqueConstraintViolationException) {
            return;
        }
        if (! empty($media['id'])) {
            $this->attach($device, $message, (string) $media['id']);
        }
    }

    /** The template's text with what was filled in, as the customer read it. */
    private function templateText(array $m, array $template): string
    {
        $part = fn (array $components, string $type) => (array) collect($components)->first(fn ($c) => strcasecmp((string) ($c['type'] ?? ''), $type) === 0);
        $lines = [];
        foreach (['header', 'body', 'footer'] as $name) {
            $fill = [];
            foreach (array_values((array) ($part((array) ($m['template']['components'] ?? []), $name)['parameters'] ?? [])) as $i => $p) {
                $fill[$p['parameter_name'] ?? $i + 1] = $p['text'] ?? $p['currency']['fallback_value'] ?? $p['date_time']['fallback_value'] ?? '';
            }
            $lines[] = preg_replace_callback('/\{\{\s*(\w+)\s*\}\}/', fn ($x) => $fill[$x[1]] ?? $x[0], (string) ($part((array) ($template['components'] ?? []), $name)['text'] ?? ''));
        }

        return implode("\n\n", array_filter($lines)) ?: 'Template: '.($m['template']['name'] ?? 'unknown');
    }

    /** A message with buttons, a list or a form: its text, then the buttons. */
    private function interactiveText(array $i): string
    {
        $action = (array) ($i['action'] ?? []);
        $buttons = collect((array) ($action['buttons'] ?? []))->map(fn ($b) => $b['reply']['title'] ?? null)
            ->push($action['button'] ?? null, $action['parameters']['flow_cta'] ?? $action['parameters']['display_text'] ?? null)
            ->merge(collect((array) ($action['sections'] ?? []))->flatMap(fn ($s) => collect((array) ($s['rows'] ?? []))->pluck('title')))
            ->filter()->map(fn ($b) => "• {$b}")->implode("\n");

        return implode("\n\n", array_filter([$i['header']['text'] ?? null, $i['body']['text'] ?? null, $i['footer']['text'] ?? null, $buttons])) ?: 'Sent something Sahut cannot show.';
    }

    /** @return array{0: ?string, 1: ?string} our message type and its text; type null for what is not a message */
    private function content(array $m): array
    {
        $type = (string) ($m['type'] ?? '');

        return match ($type) {
            'text' => ['text', $m['text']['body'] ?? null],
            'image', 'video', 'document' => [$type, $m[$type]['caption'] ?? null],
            'audio', 'sticker' => [$type, null],
            'location' => ['location', trim(($m['location']['name'] ?? '').' '.($m['location']['address'] ?? '')."\nhttps://maps.google.com/?q=".($m['location']['latitude'] ?? '').','.($m['location']['longitude'] ?? ''))],
            'contacts' => ['contact', collect($m['contacts'] ?? [])->map(fn ($c) => trim(($c['name']['formatted_name'] ?? '').' '.collect($c['phones'] ?? [])->pluck('phone')->implode(', ')))->implode("\n")],
            'button' => ['text', $m['button']['text'] ?? null],
            'interactive' => ['text', $m['interactive']['button_reply']['title'] ?? $m['interactive']['list_reply']['title'] ?? $m['interactive']['nfm_reply']['body'] ?? 'Answered a form'],
            'system' => [null, null],
            default => ['text', 'Sent something Sahut cannot show. Ask them to send it another way.'],
        };
    }

    private function attach(Device $device, Message $message, string $mediaId): void
    {
        try {
            $bytes = $this->cloud->download($device, $mediaId);
        } catch (GatewayException $e) {
            Log::warning('Could not download a WhatsApp file.', ['message' => $message->id, 'error' => $e->getMessage()]);

            return;
        }
        $mime = trim(explode(';', (string) $message->media_mime)[0]);
        $ext = preg_replace('/[^a-z0-9]/i', '', pathinfo((string) $message->media_name, PATHINFO_EXTENSION)) ?: (MimeTypes::getDefault()->getExtensions($mime)[0] ?? 'bin');
        $path = "media/{$device->id}/".Str::uuid().'.'.$ext;
        if (Storage::disk('local')->put($path, $bytes)) {
            $message->update(['media_path' => $path, 'media_size' => strlen($bytes)]);
        } else {
            Log::error('Could not store an incoming file. Check that storage/app/private/media is writable (Settings › System check).', ['path' => $path]);
        }
    }

    private function find(Device $device, ?string $waId): ?Message
    {
        return $waId ? Message::where('wa_id', $waId)->whereHas('conversation', fn ($q) => $q->where('device_id', $device->id))->first() : null;
    }

    private function react(Device $device, array $m, string $who, ?string $name): void
    {
        $target = $this->find($device, $m['reaction']['message_id'] ?? null);
        if (! $target) {
            return;
        }
        $reactions = $target->reactions ?? [];
        $emoji = trim((string) ($m['reaction']['emoji'] ?? ''));
        if ($emoji === '') {
            unset($reactions[$who]);
        } else {
            $reactions[$who] = ['emoji' => $emoji, 'name' => $name];
        }
        $target->update(['reactions' => $reactions ?: null]);
    }

    /** Sent, delivered, read or failed. They can arrive out of order, so a message never goes back a step. */
    private function status(Device $device, array $s): void
    {
        $message = $this->find($device, $s['id'] ?? null);
        $status = ($s['status'] ?? '') === 'played' ? 'read' : ($s['status'] ?? '');
        if (! $message || ! $message->from_me || $message->status === 'failed') {
            return;
        }
        if ($status === 'failed') {
            $e = $s['errors'][0] ?? [];
            $message->update(['status' => 'failed', 'error' => mb_strimwidth(WhatsAppCloud::explain((int) ($e['code'] ?? 0), $e['error_data']['details'] ?? $e['title'] ?? null), 0, 250, '…')]);

            return;
        }
        $rank = ['sent' => 1, 'delivered' => 2, 'read' => 3];
        if (isset($rank[$status]) && $rank[$status] > ($rank[$message->status] ?? 0)) {
            $message->update(['status' => $status]);
        }
    }
}
