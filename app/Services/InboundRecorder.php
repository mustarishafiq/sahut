<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Message;

/** Saves a message that came in on any channel and moves its chat, ticket and unread count along. */
class InboundRecorder
{
    public function __construct(private AutoTicketService $autoTickets) {}

    /**
     * @param  array<string, mixed>  $attributes  of the message
     * @param  array<string, mixed>  $payload  the gateway's payload, for group mentions
     * @param  bool  $automatic  a newsletter, bounce or out-of-office reply: shown, but never opens or reopens a ticket
     */
    public function record(Device $device, Conversation $conversation, array $attributes, array $payload = [], bool $automatic = false): Message
    {
        $message = $conversation->messages()->create($attributes);
        $fromMe = (bool) $message->from_me;

        if (! $conversation->last_message_at || $message->sent_at->gte($conversation->last_message_at)) {
            $conversation->last_message_at = $message->sent_at;
            $conversation->last_message_preview = $message->preview();
            $conversation->last_message_from_me = $fromMe;
        }
        if (! $fromMe) {
            $conversation->unread_count++;
            $conversation->status = 'open';
            if (! $automatic) {
                // The requester answered: a ticket waiting on them is back with the team.
                $conversation->tickets()->where('status', 'waiting')->update(['status' => 'open']);
            }
        }
        $conversation->save();

        if (! $fromMe && ! $automatic) {
            $this->autoTickets->evaluate($device, $conversation, $message, $payload);
        }

        return $message;
    }
}
