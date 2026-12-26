<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\Device;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * Meta's official WhatsApp Cloud API: the only class that knows its endpoints.
 * Every method throws GatewayException with a message fit to show a person. Sends are never retried.
 */
class WhatsAppCloud
{
    private function http(Device $device, int $timeout): PendingRequest
    {
        return Http::baseUrl(rtrim((string) config('services.whatsapp_cloud.url'), '/').'/'.config('services.whatsapp_cloud.version'))
            ->withToken((string) ($device->config['token'] ?? ''))
            ->acceptJson()
            ->timeout($timeout);
    }

    /** @param  callable(PendingRequest): Response  $request */
    private function call(Device $device, callable $request, int $timeout = 15): array
    {
        try {
            $res = $request($this->http($device, $timeout));
        } catch (ConnectionException) {
            throw new GatewayException(__('Could not reach WhatsApp (Meta). Check the chat before sending again: it may have gone through.'));
        }
        if ($res->failed()) {
            $code = (int) $res->json('error.code');
            throw new GatewayException(self::explain($code, $res->json('error.error_user_msg') ?: $res->json('error.error_data.details') ?: $res->json('error.message')), $res->status());
        }

        return $res->json() ?? [];
    }

    /** Meta's error, in words staff can act on. */
    public static function explain(int $code, ?string $message): string
    {
        return match ($code) {
            190 => __('Meta refused the access token of this line. Enter a new one in Settings › Lines.'),
            131047 => __('More than 24 hours have passed since the customer last wrote. Send a template instead.'),
            131026 => __('WhatsApp could not deliver this message. The number may not be on WhatsApp.'),
            130429, 131056, 80007 => __('WhatsApp is limiting how fast this line can send. Wait a little, then try again.'),
            131042 => __('Meta has a payment problem with this WhatsApp account. Check billing in Meta Business settings.'),
            default => __('WhatsApp (Meta) said: :message', ['message' => $message ?: "error {$code}"]),
        };
    }

    /** @return array{phone: ?string, name: ?string} the number behind the phone number ID; also proves the token works */
    public function phone(Device $device): array
    {
        $r = $this->call($device, fn ($h) => $h->get("/{$device->external_id}", ['fields' => 'display_phone_number,verified_name']));

        return ['phone' => preg_replace('/\D+/', '', (string) ($r['display_phone_number'] ?? '')) ?: null, 'name' => $r['verified_name'] ?? null];
    }

    /** Ask Meta to send this account's messages to our app's webhook. */
    public function subscribe(Device $device): void
    {
        $this->call($device, fn ($h) => $h->post('/'.$device->config['waba_id'].'/subscribed_apps'));
    }

    public function sendText(Conversation $conversation, string $text, ?string $quotedId = null): array
    {
        return $this->send($conversation, ['type' => 'text', 'text' => ['body' => $text, 'preview_url' => true]], $quotedId);
    }

    /** @param  'image'|'video'|'audio'|'document'  $type */
    public function sendMedia(Conversation $conversation, string $type, string $bytes, string $mime, string $name, ?string $caption, ?string $quotedId, bool $voice): array
    {
        $device = $conversation->device;
        $mime = strtolower(trim(explode(';', $mime)[0]));
        // What Meta does not take as a picture, video or audio still goes out as a file.
        if (($type === 'image' && (! in_array($mime, ['image/jpeg', 'image/png'], true) || strlen($bytes) > 5 * 1048576))
            || ($type === 'video' && ! in_array($mime, ['video/mp4', 'video/3gpp'], true))
            || ($type === 'audio' && ! in_array($mime, ['audio/aac', 'audio/amr', 'audio/mpeg', 'audio/mp4', 'audio/ogg'], true))) {
            $type = 'document';
        }
        $id = $this->call($device, fn ($h) => $h->attach('file', $bytes, $name, ['Content-Type' => $mime])
            ->post("/{$device->external_id}/media", ['messaging_product' => 'whatsapp', 'type' => $mime]), 60)['id'] ?? null;

        $sent = $this->send($conversation, ['type' => $type, $type => array_filter([
            'id' => $id,
            'caption' => $type === 'audio' ? null : $caption,
            'filename' => $type === 'document' ? $name : null,
            'voice' => $type === 'audio' && $voice ? true : null,
        ], fn ($v) => $v !== null)], $quotedId);

        return $sent;
    }

    /** @param  list<string>  $values  what goes in the template's {{1}}, {{2}}, … (or named fields, in order) */
    public function sendTemplate(Conversation $conversation, array $template, array $values): array
    {
        $parameters = array_map(fn (string $value, string $name) => array_filter([
            'type' => 'text',
            'parameter_name' => ctype_digit($name) ? null : $name,
            'text' => $value,
        ], fn ($v) => $v !== null), $values, $template['fields']);

        return $this->send($conversation, ['type' => 'template', 'template' => array_filter([
            'name' => $template['name'],
            'language' => ['code' => $template['language']],
            'components' => $parameters ? [['type' => 'body', 'parameters' => $parameters]] : null,
        ])], null);
    }

    private function send(Conversation $conversation, array $content, ?string $quotedId): array
    {
        $device = $conversation->device;
        $to = $conversation->phone
            ? ['to' => $conversation->phone]
            : ['recipient' => $conversation->wa_user_id]; // someone with a username who hides their number
        $r = $this->call($device, fn ($h) => $h->post("/{$device->external_id}/messages", array_filter([
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            ...$to,
            'context' => $quotedId ? ['message_id' => $quotedId] : null,
            ...$content,
        ])), 30);
        $id = $r['messages'][0]['id'] ?? null;

        return ['id' => $id, 'key' => $id ? ['id' => $id] : null];
    }

    public function markRead(Device $device, string $messageId): void
    {
        $this->call($device, fn ($h) => $h->post("/{$device->external_id}/messages", ['messaging_product' => 'whatsapp', 'status' => 'read', 'message_id' => $messageId]), 5);
    }

    /** The bytes of a file a customer sent. */
    public function download(Device $device, string $mediaId): string
    {
        $url = (string) ($this->call($device, fn ($h) => $h->get("/{$mediaId}"))['url'] ?? '');
        $host = (string) parse_url($url, PHP_URL_HOST);
        // The access token goes along with this request, so only ever to Meta.
        if (! str_starts_with($url, 'https://') || ! preg_match('/(^|\.)(fbsbx\.com|facebook\.com|fbcdn\.net|whatsapp\.net)$/', $host)) {
            throw new GatewayException(__('Meta gave no usable address for this file.'));
        }
        try {
            $res = Http::withToken((string) $device->config['token'])->timeout(30)->get($url);
        } catch (ConnectionException) {
            throw new GatewayException(__('Could not download the file from Meta.'));
        }
        if ($res->failed()) {
            throw new GatewayException(__('Meta answered :status for this file.', ['status' => $res->status()]));
        }

        return $res->body();
    }

    /**
     * Approved templates that staff can fill in here: text only, with fields in the body alone.
     *
     * @return list<array{id: string, name: string, language: string, body: string, fields: list<string>}>
     */
    public function templates(Device $device): array
    {
        $rows = $this->call($device, fn ($h) => $h->get('/'.$device->config['waba_id'].'/message_templates', ['status' => 'APPROVED', 'fields' => 'id,name,language,category,components', 'limit' => 200]))['data'] ?? [];
        $out = [];
        foreach ($rows as $t) {
            if (($t['category'] ?? '') === 'AUTHENTICATION') {
                continue;
            }
            $body = '';
            $usable = true;
            foreach ($t['components'] ?? [] as $c) {
                $type = strtoupper($c['type'] ?? '');
                if ($type === 'BODY') {
                    $body = (string) ($c['text'] ?? '');
                } elseif ($type === 'HEADER') {
                    $usable = $usable && strtoupper($c['format'] ?? '') === 'TEXT' && ! str_contains((string) ($c['text'] ?? ''), '{{');
                } elseif ($type === 'BUTTONS') {
                    $usable = $usable && collect($c['buttons'] ?? [])->every(fn ($b) => in_array($b['type'] ?? '', ['QUICK_REPLY', 'PHONE_NUMBER', 'URL'], true) && ! str_contains((string) ($b['url'] ?? ''), '{{'));
                } elseif ($type !== 'FOOTER') {
                    $usable = false;
                }
            }
            if (! $usable || $body === '') {
                continue;
            }
            preg_match_all('/\{\{\s*(\w+)\s*\}\}/', $body, $m);
            $out[] = ['id' => (string) $t['id'], 'name' => $t['name'], 'language' => $t['language'], 'body' => $body, 'fields' => array_values(array_unique($m[1]))];
        }

        return $out;
    }
}
