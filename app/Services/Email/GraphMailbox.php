<?php

namespace App\Services\Email;

use App\Models\Device;
use App\Services\GatewayException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Symfony\Component\Mime\Email;

/** Microsoft 365, through Graph with an app registration (Mail.Read and Mail.Send), as it takes no passwords. */
class GraphMailbox implements EmailMailbox
{
    private const PER_RUN = 50;

    private const MAX_BYTES = 30 * 1048576;

    public function fetch(Device $device): iterable
    {
        $state = $device->sync_state;
        if (! isset($state['since'])) {
            yield ['raw' => null, 'state' => ['since' => now()->utc()->format('Y-m-d\TH:i:s\Z'), 'seen' => []], 'key' => 'start', 'oversize' => false];

            return;
        }

        $token = $this->token($device);
        $rows = $this->call(fn () => $this->http($token)->get($this->user($device).'/mailFolders/inbox/messages', [
            '$select' => 'id,receivedDateTime,hasAttachments',
            '$filter' => "receivedDateTime ge {$state['since']}",
            '$orderby' => 'receivedDateTime asc',
            '$top' => self::PER_RUN,
        ]))->json('value') ?? [];

        foreach ($rows as $row) {
            // The filter includes the last moment read, so nothing from that same second is missed.
            if (in_array($row['id'], $state['seen'], true)) {
                continue;
            }
            $raw = $this->call(fn () => $this->http($token, 60)->get($this->user($device)."/messages/{$row['id']}/\$value"))->body();
            $oversize = strlen($raw) > self::MAX_BYTES;
            $state = $row['receivedDateTime'] === $state['since']
                ? ['since' => $state['since'], 'seen' => [...$state['seen'], $row['id']]]
                : ['since' => $row['receivedDateTime'], 'seen' => [$row['id']]];

            yield ['raw' => $oversize ? Str::before($raw, "\r\n\r\n")."\r\n\r\n" : $raw, 'state' => $state, 'key' => $row['id'], 'oversize' => $oversize];
        }
    }

    public function send(Device $device, Email $email): void
    {
        $token = $this->token($device);
        $this->call(fn () => $this->http($token, 60)
            ->withBody(base64_encode($email->toString()), 'text/plain')
            ->post($this->user($device).'/sendMail'), sending: true);
    }

    public function check(Device $device): void
    {
        $token = $this->token($device);
        // The app's granted permissions are inside the token: a missing Mail.Send would otherwise show only on the first reply.
        $claims = json_decode((string) base64_decode(strtr(explode('.', $token)[1] ?? '', '-_', '+/')), true);
        if (is_array($claims) && ! in_array('Mail.Send', $claims['roles'] ?? [], true)) {
            throw new GatewayException(__('The Microsoft app may not send email. Add the application permission Mail.Send and grant admin consent.'));
        }
        $this->call(fn () => $this->http($token)->get($this->user($device).'/mailFolders/inbox/messages', ['$select' => 'id', '$top' => 1]));
    }

    private function user(Device $device): string
    {
        return '/users/'.rawurlencode((string) $device->external_id);
    }

    private function http(string $token, int $timeout = 20): PendingRequest
    {
        return Http::baseUrl('https://graph.microsoft.com/v1.0')->withToken($token)->timeout($timeout);
    }

    private function token(Device $device): string
    {
        $c = $device->config;
        try {
            $res = Http::asForm()->timeout(15)->post('https://login.microsoftonline.com/'.rawurlencode($c['tenant_id']).'/oauth2/v2.0/token', [
                'grant_type' => 'client_credentials',
                'client_id' => $c['client_id'],
                'client_secret' => $c['client_secret'],
                'scope' => 'https://graph.microsoft.com/.default',
            ]);
        } catch (ConnectionException) {
            throw new GatewayException(__('Could not reach Microsoft to sign in.'));
        }
        if (! $res->successful() || ! $res->json('access_token')) {
            throw new GatewayException(__('Microsoft refused the sign-in. Check the tenant ID, client ID and client secret; secrets expire.'));
        }

        return $res->json('access_token');
    }

    /** @param  callable(): Response  $request */
    private function call(callable $request, bool $sending = false): Response
    {
        try {
            $res = $request();
        } catch (ConnectionException) {
            throw new GatewayException($sending
                ? __('Could not confirm the email was sent. Check the mailbox\'s Sent folder before sending again.')
                : __('Could not reach Microsoft 365.'));
        }
        if ($res->failed()) {
            throw new GatewayException(match ($res->status()) {
                401, 403 => __('Microsoft does not let the app use this mailbox. Give it the application permissions Mail.Read and Mail.Send, and grant admin consent.'),
                404 => __('Microsoft 365 has no mailbox with this address.'),
                429 => __('Microsoft 365 is limiting requests. Try again in a few minutes.'),
                default => __('Microsoft 365 said: :message', ['message' => $res->json('error.message') ?: "error {$res->status()}"]),
            });
        }

        return $res;
    }
}
