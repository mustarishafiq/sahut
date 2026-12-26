<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;

/**
 * The WhatsApp Gateway (../whatsapp-gateway): the only class that knows its endpoints.
 * Every method throws GatewayException with a message fit to show a person.
 */
class WhatsAppGateway
{
    private function http(int $timeout = 10): PendingRequest
    {
        $url = rtrim((string) config('services.wa_gateway.url'), '/');
        if ($url === '') {
            throw new GatewayException(__('The WhatsApp Gateway address is not set (WA_GATEWAY_URL).'));
        }

        return Http::baseUrl($url)
            ->withToken((string) config('services.wa_gateway.token'))
            ->acceptJson()
            ->timeout($timeout);
    }

    private function call(string $method, string $path, array $body = [], int $timeout = 10): array
    {
        try {
            $res = $this->http($timeout)->send($method, $path, $body ? ['json' => $body] : []);
        } catch (ConnectionException) {
            throw new GatewayException(__('Could not reach the WhatsApp Gateway. Make sure it is running.'));
        }

        if ($res->status() === 401) {
            throw new GatewayException(__('The WhatsApp Gateway token does not match (WA_GATEWAY_TOKEN).'));
        }
        if ($res->status() === 409) {
            throw new GatewayException(__('This line is not connected to WhatsApp. Scan the QR code in Settings › Lines, then try again.'), 409);
        }
        if ($res->failed()) {
            throw new GatewayException($res->json('message') ?: __('The WhatsApp Gateway answered :status.', ['status' => $res->status()]), $res->status());
        }

        return $res->json() ?? [];
    }

    /** Whether the gateway is up and takes our token, with the sessions it holds. */
    public function health(): array
    {
        return $this->call('GET', '/health', timeout: 4);
    }

    public function session(string $id): array
    {
        return $this->call('GET', "/sessions/{$id}", timeout: 4);
    }

    public function start(string $id): array
    {
        return $this->call('POST', "/sessions/{$id}/start");
    }

    public function logout(string $id): array
    {
        return $this->call('POST', "/sessions/{$id}/logout");
    }

    /** @param  array|null  $quoted  the message replied to: {key, message}, as ReplySender builds it */
    public function sendText(string $id, string $to, string $text, ?array $quoted = null): array
    {
        return $this->call('POST', "/sessions/{$id}/send", array_filter(['to' => $to, 'text' => $text, 'quoted' => $quoted], fn ($v) => $v !== null), 30);
    }

    /**
     * @param  'image'|'video'|'audio'|'document'  $type
     * @param  bool  $ptt  audio shown as a voice note (Ogg Opus), not as an audio file
     */
    public function sendMedia(string $id, string $to, string $type, string $base64, string $mime, string $fileName, ?string $caption, ?array $quoted = null, bool $ptt = false): array
    {
        return $this->call('POST', "/sessions/{$id}/send", array_filter([
            'to' => $to,
            'mediaType' => $type,
            'media' => ['base64' => $base64, 'mimetype' => $mime, 'fileName' => $fileName],
            'caption' => $caption,
            'quoted' => $quoted,
            'ptt' => $ptt ?: null,
        ], fn ($v) => $v !== null), 60);
    }

    /** @return list<array{id: string, name: ?string, size: ?int, onlyAdminsCanSend: bool}> the groups the number is in */
    public function groups(string $id): array
    {
        return $this->call('GET', "/sessions/{$id}/groups", timeout: 20)['groups'] ?? [];
    }

    public function markRead(string $id, array $key): void
    {
        $this->call('POST', "/sessions/{$id}/read", ['key' => $key]);
    }

    public function addWebhook(string $id, string $url, string $secret): array
    {
        return $this->call('PUT', "/sessions/{$id}/webhooks", ['url' => $url, 'secret' => $secret]);
    }

    public function removeWebhook(string $id, string $url): void
    {
        $this->call('DELETE', "/sessions/{$id}/webhooks", ['url' => $url]);
    }
}
