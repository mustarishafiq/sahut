<?php

namespace App\Services\Email;

use App\Models\Device;
use App\Services\GatewayException;
use Symfony\Component\Mime\Email;

/**
 * One way of reaching a mailbox (IMAP with SMTP, or Microsoft Graph).
 * Every method throws GatewayException with a message fit to show a person.
 */
interface EmailMailbox
{
    /**
     * New emails since $device->sync_state, oldest first, as raw MIME. Nothing in the mailbox is changed:
     * not even the read marks. The first run yields only the starting point, so old mail stays out.
     *
     * @return iterable<array{raw: ?string, state: array, key: string, oversize: bool}>
     *
     * @throws GatewayException
     */
    public function fetch(Device $device): iterable;

    /** Send one finished MIME message. Never retried: a timeout may still have been delivered. */
    public function send(Device $device, Email $email): void;

    /** Sign in for reading and for sending, without sending anything. */
    public function check(Device $device): void;
}
