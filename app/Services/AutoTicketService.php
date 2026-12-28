<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Message;
use App\Models\Ticket;
use App\Models\TicketBlock;
use App\Models\TicketRule;
use App\Support\TicketKeywords;

/**
 * Evaluates incoming WhatsApp messages and emails against a line's linked TicketRule
 * and silently opens a helpdesk ticket when conditions match.
 */
class AutoTicketService
{
    /**
     * Evaluate an incoming message and create a ticket if the line's rule matches.
     * Never sends anything to the requester.
     */
    public function evaluate(Device $device, Conversation $conversation, Message $message, array $payload = []): ?Ticket
    {
        if ($message->from_me || (blank($message->body) && ! $device->isEmail())) {
            return null;
        }

        if (! $device->auto_ticket_enabled || ! $device->ticket_rule_id) {
            return null;
        }

        $rule = $device->relationLoaded('ticketRule') ? $device->ticketRule : $device->ticketRule()->first();
        if (! $rule || ! $rule->enabled) {
            return null;
        }

        // The team blocked this sender from opening tickets.
        if (TicketBlock::covers($conversation)) {
            return null;
        }

        // A chat holds at most one unresolved ticket at a time.
        if ($conversation->openTicket()->exists()) {
            return null;
        }

        $result = $this->match($rule, $device, $device->isEmail() ? trim($conversation->subject."\n".$message->body) : (string) $message->body, $conversation->is_group, $payload, $message->sender_name ?: $conversation->displayName());
        if (! $result['matched']) {
            return null;
        }

        return $conversation->tickets()->create([
            // An email already says what it is about.
            'subject' => $device->isEmail() && filled($conversation->subject) ? mb_strimwidth($conversation->subject, 0, 160, '…') : $result['subject'],
            'status' => 'open',
            'priority' => $result['priority'],
            'type' => $result['type'],
            'opened_by' => null,
            'ticket_rule_id' => $rule->id,
            'matched_keyword' => mb_strimwidth((string) $result['keyword'], 0, 60, ''),
        ]);
    }

    /**
     * Dry-run a sample message against a rule (for Settings › Auto-tickets test checker).
     *
     * @return array{matched: bool, reason: string, keyword: ?string, type: ?string, priority: string, subject: ?string}
     */
    public function simulate(TicketRule $rule, ?Device $device, string $text, bool $isGroup, bool $mentionedByGateway = false): array
    {
        $payload = $mentionedByGateway ? ['mentionedMe' => true] : [];

        return $this->match($rule, $device, $text, $isGroup, $payload);
    }

    /**
     * @return array{matched: bool, reason: string, keyword: ?string, type: ?string, priority: string, subject: ?string}
     */
    private function match(TicketRule $rule, ?Device $device, string $text, bool $isGroup, array $payload = [], ?string $senderName = null): array
    {
        $priority = $rule->default_priority ?: 'normal';
        $type = $rule->default_type ?: null;

        if (! $rule->enabled) {
            return ['matched' => false, 'reason' => __('This rule is turned off.'), 'keyword' => null, 'type' => $type, 'priority' => $priority, 'subject' => null];
        }

        if ($isGroup) {
            if (! $rule->group_enabled) {
                return ['matched' => false, 'reason' => __('Group chats are turned off for this rule.'), 'keyword' => null, 'type' => $type, 'priority' => $priority, 'subject' => null];
            }
            if (! $this->isMentioned($device, $rule, $text, $payload)) {
                return ['matched' => false, 'reason' => __('No mention of the line or alias was found in this group message.'), 'keyword' => null, 'type' => $type, 'priority' => $priority, 'subject' => null];
            }
        } elseif (! $rule->direct_enabled) {
            return ['matched' => false, 'reason' => __('Personal chats are turned off for this rule.'), 'keyword' => null, 'type' => $type, 'priority' => $priority, 'subject' => null];
        }

        $keyword = $this->findKeyword($text, $rule->keywords ?? []);
        if ($keyword === null) {
            return ['matched' => false, 'reason' => __('No trigger keyword matched this message.'), 'keyword' => null, 'type' => $type, 'priority' => $priority, 'subject' => null];
        }

        if ($rule->auto_detect_type) {
            $type = $this->detectType($text) ?? $type;
        }
        if ($rule->auto_detect_priority) {
            $priority = $this->detectPriority($text) ?? $priority;
        }

        return [
            'matched' => true,
            'reason' => __('The word “:word” is one of its keywords.', ['word' => $keyword]),
            'keyword' => $keyword,
            'type' => $type,
            'priority' => $priority,
            'subject' => $this->buildSubject($text, $device, $rule, $senderName),
        ];
    }

    /** Check whether a group message mentions this line (gateway metadata, @phone, or configured @alias). */
    public function isMentioned(?Device $device, TicketRule $rule, string $text, array $payload = []): bool
    {
        if (! empty($payload['mentionedMe'])) {
            return true;
        }

        $phoneDigits = $device?->phone ? preg_replace('/\D+/', '', $device->phone) : '';

        $gatewayMentions = $payload['mentions'] ?? $payload['mentionedJids'] ?? [];
        if ($phoneDigits !== '' && is_array($gatewayMentions)) {
            foreach ($gatewayMentions as $jid) {
                if (! is_string($jid)) {
                    continue;
                }
                $jidDigits = preg_replace('/\D+/', '', explode('@', explode(':', $jid)[0])[0]);
                if ($jidDigits !== '' && $jidDigits === $phoneDigits) {
                    return true;
                }
            }
        }

        if ($phoneDigits !== '' && preg_match('/(?:^|[^\pL\pN_.])@\+?'.preg_quote($phoneDigits, '/').'(?!\d)/u', $text) === 1) {
            return true;
        }

        foreach ($rule->mention_aliases ?? [] as $alias) {
            $alias = ltrim(trim((string) $alias), '@');
            if ($alias === '') {
                continue;
            }
            if (preg_match('/(?:^|[^\pL\pN_.])@'.preg_quote($alias, '/').'(?![\pL\pN_])/iu', $text) === 1) {
                return true;
            }
        }

        return false;
    }

    /**
     * Find the first matching keyword in the message using Unicode word boundaries,
     * preferring longer phrases over shorter words.
     *
     * @param  list<string>  $keywords
     */
    public function findKeyword(string $text, array $keywords): ?string
    {
        $sorted = array_values(array_filter(array_map(fn ($k) => trim((string) $k), $keywords), fn ($k) => $k !== ''));
        usort($sorted, fn (string $a, string $b) => mb_strlen($b) <=> mb_strlen($a));

        foreach ($sorted as $keyword) {
            if ($this->containsWord($text, $keyword)) {
                return $keyword;
            }
        }

        return null;
    }

    public function detectType(string $text): ?string
    {
        foreach (TicketKeywords::BY_TYPE as $type => $words) {
            if ($this->findKeyword($text, $words) !== null) {
                return $type;
            }
        }

        return null;
    }

    public function detectPriority(string $text): ?string
    {
        foreach (TicketKeywords::BY_PRIORITY as $priority => $words) {
            if ($this->findKeyword($text, $words) !== null) {
                return $priority;
            }
        }

        return null;
    }

    private function containsWord(string $text, string $phrase): bool
    {
        $escaped = preg_quote($phrase, '/');
        // Allow flexible whitespace inside multi-word phrases.
        $escaped = preg_replace('/\\\\\s+/', '\s+', $escaped) ?? $escaped;

        return preg_match('/(?<![\pL\pN])'.$escaped.'(?![\pL\pN])/iu', $text) === 1;
    }

    private function buildSubject(string $text, ?Device $device, TicketRule $rule, ?string $senderName = null): string
    {
        $clean = $text;

        $phoneDigits = $device?->phone ? preg_replace('/\D+/', '', $device->phone) : '';
        if ($phoneDigits !== '') {
            $clean = (string) preg_replace('/(?:^|(?<=[^\pL\pN_.]))@\+?'.preg_quote($phoneDigits, '/').'(?!\d)/u', '', $clean);
        }

        foreach ($rule->mention_aliases ?? [] as $alias) {
            $alias = ltrim(trim((string) $alias), '@');
            if ($alias !== '') {
                $clean = (string) preg_replace('/(?:^|(?<=[^\pL\pN_.]))@'.preg_quote($alias, '/').'(?![\pL\pN_])/iu', '', $clean);
            }
        }

        $clean = trim((string) preg_replace('/\s+/', ' ', $clean));
        $clean = trim($clean, " \t\n\r\0\x0B,:;-");

        if ($clean === '') {
            return $senderName ? mb_strimwidth("Support request from {$senderName}", 0, 160, '…') : 'Support request';
        }

        return mb_strimwidth($clean, 0, 160, '…');
    }
}
