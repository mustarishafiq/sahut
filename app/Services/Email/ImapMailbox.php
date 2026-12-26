<?php

namespace App\Services\Email;

use App\Models\Device;
use App\Services\GatewayException;
use DirectoryTree\ImapEngine\Mailbox;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport;
use Symfony\Component\Mailer\Transport\Smtp\Stream\SocketStream;
use Symfony\Component\Mime\Email;
use Throwable;

/** Gmail and ordinary mail hosting: read over IMAP, sent over SMTP. */
class ImapMailbox implements EmailMailbox
{
    private const PER_RUN = 30;

    /** Bigger emails are listed with their subject only, to keep PHP within its memory. */
    private const MAX_BYTES = 30 * 1048576;

    public function fetch(Device $device): iterable
    {
        $mailbox = $this->imap($device);
        try {
            $inbox = $mailbox->inbox();
            $status = $inbox->status();
            $validity = (int) ($status['UIDVALIDITY'] ?? 0);
            $next = (int) ($status['UIDNEXT'] ?? 1);
            $state = $device->sync_state;

            if (! isset($state['last_uid'])) {
                yield ['raw' => null, 'state' => ['validity' => $validity, 'last_uid' => $next - 1], 'key' => 'start', 'oversize' => false];

                return;
            }

            $last = (int) $state['last_uid'];
            if ((int) $state['validity'] !== $validity) {
                // The server renumbered the mailbox: read the last days again; what is already here is recognised by its id.
                $uids = $inbox->messages()->since(now()->subDays(3))->uids();
            } elseif ($next - 1 <= $last) {
                return;
            } else {
                // "n:*" always answers with at least the last email, even an old one.
                $uids = $inbox->messages()->uid($last + 1, INF)->uids()->filter(fn (int $uid) => $uid > $last);
                $uids = $uids->sort()->values()->take(self::PER_RUN);
            }

            foreach ($uids->sort()->values() as $uid) {
                $size = (int) $inbox->messages()->leaveUnread()->withSize()->find($uid)?->size();
                $oversize = $size > self::MAX_BYTES;
                $query = $inbox->messages()->leaveUnread()->withHeaders();
                $message = ($oversize ? $query : $query->withBody())->find($uid);

                yield ['raw' => $message ? (string) $message : null, 'state' => ['validity' => $validity, 'last_uid' => $uid], 'key' => (string) $uid, 'oversize' => $oversize];
            }
            if ((int) $state['validity'] !== $validity) {
                yield ['raw' => null, 'state' => ['validity' => $validity, 'last_uid' => $next - 1], 'key' => 'start', 'oversize' => false];
            }
        } catch (GatewayException $e) {
            throw $e;
        } catch (Throwable $e) {
            throw self::readError($e);
        } finally {
            rescue(fn () => $mailbox->disconnect(), report: false);
        }
    }

    public function send(Device $device, Email $email): void
    {
        $smtp = $this->smtp($device);
        try {
            $smtp->send($email);
        } catch (TransportExceptionInterface $e) {
            throw self::sendError($e);
        } finally {
            rescue(fn () => $smtp->stop(), report: false);
        }

        // Gmail files sent mail by itself; ordinary hosting does not, so put a copy in Sent once the reply is on its way.
        if (($device->config['provider'] ?? '') !== 'gmail') {
            $raw = $email->toString();
            defer(fn () => $this->fileInSent($device, $raw));
        }
    }

    public function check(Device $device): void
    {
        $mailbox = $this->imap($device);
        try {
            $mailbox->inbox()->status();
        } catch (Throwable $e) {
            throw self::readError($e);
        } finally {
            rescue(fn () => $mailbox->disconnect(), report: false);
        }

        $smtp = $this->smtp($device);
        try {
            $smtp->start();
        } catch (TransportExceptionInterface $e) {
            throw self::sendError($e);
        } finally {
            rescue(fn () => $smtp->stop(), report: false);
        }
    }

    protected function imap(Device $device): Mailbox
    {
        $c = $device->config;

        return new Mailbox([
            'host' => $c['imap_host'],
            'port' => (int) $c['imap_port'],
            'encryption' => (int) $c['imap_port'] === 993 ? 'ssl' : 'starttls',
            'username' => $c['username'],
            'password' => $c['password'],
            'timeout' => 15,
        ]);
    }

    protected function smtp(Device $device): EsmtpTransport
    {
        $c = $device->config;
        $ssl = (int) $c['smtp_port'] === 465;
        $smtp = new EsmtpTransport($c['smtp_host'], (int) $c['smtp_port'], $ssl);
        $smtp->setRequireTls(true); // never the password over an open connection
        $smtp->setUsername($c['username']);
        $smtp->setPassword($c['password']);
        $stream = $smtp->getStream();
        if ($stream instanceof SocketStream) {
            $stream->setTimeout(20);
        }

        return $smtp;
    }

    private function fileInSent(Device $device, string $raw): void
    {
        $mailbox = $this->imap($device);
        try {
            $folders = $mailbox->folders()->get();
            $sent = $folders->first(fn ($f) => in_array('\\sent', array_map(strtolower(...), $f->flags()), true))
                ?? $folders->first(fn ($f) => in_array(strtolower($f->name()), ['sent', 'sent items', 'sent messages'], true));
            $sent?->messages()->append($raw, ['\\Seen']);
        } catch (Throwable $e) {
            Log::info('Reply sent, but no copy could be put in the Sent folder.', ['line' => $device->id, 'error' => $e->getMessage()]);
        } finally {
            rescue(fn () => $mailbox->disconnect(), report: false);
        }
    }

    private static function readError(Throwable $e): GatewayException
    {
        report($e);
        $m = $e->getMessage();

        return new GatewayException(preg_match('/auth|login|credential|password/i', $m)
            ? __('The mail server refused the sign-in for reading. Check the username and password (Gmail needs an app password).')
            : __('Could not read the mailbox. Check the IMAP server and port, and that this server may reach it.'));
    }

    private static function sendError(Throwable $e): GatewayException
    {
        report($e);
        $m = $e->getMessage();

        return new GatewayException(match (true) {
            (bool) preg_match('/\b(535|534|530)\b|authenticat/i', $m) => __('The mail server refused the sign-in for sending. Check the username and password (Gmail needs an app password).'),
            (bool) preg_match('/\b(550|551|553|554)\b/', $m) => __('The mail server refused this email. Check the recipient\'s address.'),
            default => __('Could not confirm the email was sent. Check the SMTP server and port, and the mailbox\'s Sent folder before sending again.'),
        });
    }
}
