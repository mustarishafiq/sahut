<?php

namespace App\Services\Email;

use App\Models\Conversation;
use App\Models\Message;
use App\Services\GatewayException;
use Illuminate\Support\Str;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;

/** Writes a staff reply as an email in the same thread and sends it from the mailbox. */
class EmailSender
{
    /**
     * Who a reply goes to: whoever wrote last, with everyone else on that email in copy.
     *
     * @return array{to: ?string, cc: list<string>}
     */
    public static function recipients(Conversation $conversation): array
    {
        $own = $conversation->device->external_id;
        $last = self::lastIncoming($conversation)?->email ?? [];
        $to = ($last['reply_to'] ?? null) ?: ($last['from'] ?? null) ?: $conversation->email;
        $cc = array_values(array_unique(array_diff([...($last['to'] ?? []), ...($last['cc'] ?? [])], [$own, $to])));

        return ['to' => $to === $own ? null : $to, 'cc' => $cc];
    }

    private static function lastIncoming(Conversation $conversation): ?Message
    {
        return $conversation->messages()->where('from_me', false)->whereNotNull('email')->orderByDesc('sent_at')->orderByDesc('id')->first();
    }

    /**
     * @return array{id: string, email: array} what to save on the message
     *
     * @throws GatewayException
     */
    public function send(Conversation $conversation, string $text, ?string $bytes = null, ?string $name = null, ?string $mime = null): array
    {
        $device = $conversation->device;
        ['to' => $to, 'cc' => $cc] = self::recipients($conversation);
        if (! $to) {
            throw new GatewayException(__('This email has no address to reply to.'));
        }

        $previous = $conversation->messages()->whereNotNull('email')->orderByDesc('sent_at')->orderByDesc('id')->first();
        $last = self::lastIncoming($conversation);
        $references = $previous
            ? array_slice(array_values(array_unique([...array_reverse($previous->email['references'] ?? []), $previous->email['id']])), -20)
            : [];
        $subject = (string) ($conversation->subject ?: 'Your email');
        $subject = preg_match('/^\s*re\s*:/i', $subject) ? $subject : "Re: {$subject}";
        $id = Str::uuid().'@'.Str::after((string) $device->external_id, '@');

        $body = $text;
        if ($last && filled($last->body)) {
            $when = $last->sent_at->copy()->timezone(config('services.alerts.timezone'))->format('j M Y, H:i');
            $body .= "\n\nOn {$when}, {$last->sender_name} wrote:\n".preg_replace('/^/m', '> ', mb_strimwidth($last->body, 0, 5000, '…'));
        }

        $email = (new Email)
            ->from(new Address((string) $device->external_id, (string) ($device->config['sender_name'] ?? '') ?: $device->name))
            ->to($to)
            ->subject($subject)
            ->text($body);
        if ($cc) {
            $email->cc(...$cc);
        }
        $email->getHeaders()->addIdHeader('Message-ID', $id);
        if ($previous && preg_match('/^[^\s<>@]+@[^\s<>@]+$/', $previous->email['id'])) {
            $email->getHeaders()->addTextHeader('In-Reply-To', "<{$previous->email['id']}>");
            $email->getHeaders()->addTextHeader('References', implode(' ', array_map(fn ($r) => "<{$r}>", $references)));
        }
        if ($bytes !== null) {
            $email->attach($bytes, $name, $mime);
        }

        EmailFetcher::mailbox($device)->send($device, $email);

        return ['id' => EmailParser::key($id), 'email' => [
            'id' => $id, 'references' => array_reverse($references), 'from' => $device->external_id, 'to' => [$to], 'cc' => $cc, 'subject' => $subject,
        ]];
    }
}
