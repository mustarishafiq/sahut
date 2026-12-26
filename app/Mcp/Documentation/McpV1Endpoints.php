<?php

namespace App\Mcp\Documentation;

/**
 * The catalog the AI gateway reads at GET /api/mcp/v1/catalog: one entry per route in routes/mcp.php.
 * Write descriptions for someone who has never seen this app.
 */
class McpV1Endpoints
{
    private const BASE = '/api/mcp/v1';

    private const AUTH = ['X-API-Key', 'Bearer'];

    /** @return list<array<string, mixed>> */
    public static function all(): array
    {
        $page = [
            self::param('page', 'query', 'integer', 'Page number, from 1.'),
            self::param('per_page', 'query', 'integer', 'Rows per page.', 'min:1|max:200'),
        ];
        $id = self::param('conversation', 'path', 'integer', 'Conversation id, from GET /api/mcp/v1/conversations.', required: true);
        $conversation = [
            'id' => 42, 'name' => 'Aminah Salleh', 'channel' => 'whatsapp', 'subject' => null, 'phone' => '60123456789', 'is_group' => false, 'group_id' => null,
            'line' => ['id' => 1, 'name' => 'Sales'], 'status' => 'open', 'unread' => 2, 'waiting_reply' => true,
            'handled_by' => 'Hafiz', 'last_message' => 'Can you deliver to Shah Alam?', 'last_message_from_us' => false,
            'last_message_at' => '2026-12-09T09:12:00+00:00',
        ];
        $message = [
            'id' => 901, 'from_us' => false, 'sender' => 'Aminah', 'sender_phone' => '60123456789', 'written_via' => null,
            'type' => 'text', 'text' => 'Can you deliver to Shah Alam?', 'quoted' => null, 'attachment' => null,
            'status' => 'received', 'sent_at' => '2026-12-09T09:12:00+00:00',
        ];
        $pageMeta = ['current_page' => 1, 'last_page' => 3, 'per_page' => 50, 'total' => 120];
        $notFound = ['status' => 404, 'message' => 'Not found.'];

        return [
            self::entry('GET', '/catalog', 'Lists every endpoint of the Sahut API, with its parameters and examples.',
                response: [['method' => 'GET', 'path' => self::BASE.'/summary', 'description' => '…']]),

            self::entry('GET', '/summary', 'Gives a snapshot of the inbox: open chats, unread messages, chats waiting for a reply, messages today and how many WhatsApp lines are online.',
                response: ['open' => 18, 'unread_messages' => 7, 'waiting_reply' => 5, 'unhandled' => 3, 'done' => 240,
                    'messages_today' => ['received' => 64, 'sent' => 51], 'lines' => ['total' => 3, 'online' => 2, 'down' => 1]]),

            self::entry('GET', '/lines', 'Lists the lines of the inbox and whether each is online. A line\'s channel is whatsapp (a number linked by QR code), whatsapp_cloud (an official number on Meta\'s API) or email (a mailbox).',
                response: [['id' => 1, 'name' => 'Sales', 'channel' => 'whatsapp', 'phone' => '60111234567', 'whatsapp_name' => 'Kedai Sales', 'status' => 'open',
                    'online' => true, 'offline_since' => null, 'linked_at' => '2026-12-01T02:00:00+00:00']]),

            self::entry('GET', '/lines/{line}/groups', 'Lists the WhatsApp groups this line is a member of, with each group\'s id (what /lines/{line}/messages takes as to), member count, whether only admins may post, and its chat here if it has one.',
                params: [self::param('line', 'path', 'integer', 'Line id from /lines.', required: true)],
                response: [['id' => '120363012345678901@g.us', 'name' => 'IT Support', 'members' => 14, 'only_admins_can_send' => false, 'conversation_id' => 57]],
                errors: [['status' => 422, 'message' => 'This line is not connected to WhatsApp. Scan the QR code in Settings › Lines, then try again.'], $notFound]),

            self::entry('POST', '/lines/{line}/messages', 'Sends one WhatsApp text message to a phone number or a group from this WhatsApp line (an official number, channel whatsapp_cloud, takes no groups and can only write to someone who wrote in the last 24 hours): into the existing chat, or a new chat when there is none. For one customer or group at a time, not for broadcasts: each line may do this only a limited number of times an hour. With the API key it is signed "AI assistant" and works only if an admin turned on "AI can reply"; it is never retried, so do not send it twice.',
                params: [
                    self::param('line', 'path', 'integer', 'Line id from /lines.', required: true),
                    self::param('to', 'body', 'string', 'Phone number with country code, e.g. 60123456789 (one starting with 0 is read as Malaysian), or a group id from /lines/{line}/groups, e.g. 120363012345678901@g.us.', 'required|max:64', required: true),
                    self::param('text', 'body', 'string', 'The message.', 'required|max:4096', required: true),
                ],
                example: ['to' => '60123456789', 'text' => 'Hi Aminah, your order has been posted today.'],
                response: [...$message, 'id' => 903, 'from_us' => true, 'sender' => 'Hafiz', 'sender_phone' => null, 'written_via' => 'api',
                    'text' => 'Hi Aminah, your order has been posted today.', 'status' => 'sent', 'conversation' => $conversation],
                errors: [
                    ['status' => 403, 'message' => 'The MCP key can only read. To send messages, turn on "AI can reply" in Settings › AI access.'],
                    ['status' => 422, 'message' => '60123456789 is not on WhatsApp'],
                    ['status' => 429, 'message' => 'Sales has already sent 30 messages to numbers and groups in the last hour, the most allowed. Sahut does not send in bulk; try again later.'],
                    $notFound,
                ]),

            self::entry('GET', '/agents', 'Lists the staff who answer chats, with how many open chats each is handling. Use an id from here as handled_by_id.',
                response: [['id' => 3, 'name' => 'Hafiz', 'open_conversations' => 6]]),

            self::entry('GET', '/alerts', 'Lists recent alerts about WhatsApp lines going offline or coming back, newest first, and how each alert was sent to IT.',
                params: $page, example: '?per_page=20',
                response: [['id' => 12, 'kind' => 'down', 'message' => '⚠️ Sahut: line disconnected\n• Sales (+60 11-123 4567): stopped, since 09:02', 'sent_through' => 'whatsapp',
                    'sent_from_line' => 'Support', 'error' => null, 'at' => '2026-12-09T09:04:00+00:00']], meta: $pageMeta),

            self::entry('GET', '/messages', 'Lists new messages across all chats, oldest first, each with its chat; poll it with after_id set to the last id you saw (meta.last_id) to get only newer ones.',
                params: [
                    self::param('after_id', 'query', 'integer', 'Only messages with a higher id. Leave out to get the latest ones.'),
                    self::param('direction', 'query', 'string', 'incoming (default: from customers), outgoing (our replies) or all.', 'in:incoming,outgoing,all'),
                    self::param('line_id', 'query', 'integer', 'Only messages on this line (id from /lines).'),
                    self::param('include_groups', 'query', 'boolean', 'Include WhatsApp group chats (default true).'),
                    self::param('limit', 'query', 'integer', 'At most this many (default 50).', 'min:1|max:100'),
                ],
                example: '?after_id=900&direction=incoming',
                response: [[...$message, 'conversation' => $conversation]], meta: ['last_id' => 901, 'count' => 1],
                errors: [['status' => 422, 'message' => 'The given data was invalid.']]),

            self::entry('GET', '/messages/{message}/media', 'Downloads the file of one message (voice note, picture, video or document) as raw bytes, not JSON, with its Content-Type and file name in the headers. A message row\'s attachment.download gives this path; it is null when the file was not stored.',
                params: [self::param('message', 'path', 'integer', 'Message id, from /messages or a chat\'s messages.', required: true)],
                response: '(the file\'s bytes, e.g. Content-Type: audio/ogg)',
                errors: [['status' => 404, 'message' => 'This message\'s file was not stored, so it cannot be downloaded.'], ['status' => 404, 'message' => 'This message has no file.']]),

            self::entry('GET', '/conversations', 'Lists or searches customer chats (WhatsApp chats and email threads, which have a subject), newest activity first, with filters for status, line, staff and unread.',
                params: [
                    self::param('status', 'query', 'string', 'open (default view in the app), done, or all.', 'in:open,done,all'),
                    self::param('line_id', 'query', 'integer', 'Only chats on this line (id from /lines).'),
                    self::param('handled_by_id', 'query', 'integer', 'Only chats handled by this staff member (id from /agents).'),
                    self::param('unread_only', 'query', 'boolean', 'Only chats with unread messages.'),
                    self::param('search', 'query', 'string', 'Customer name, phone number or email subject.'),
                    self::param('sort_by', 'query', 'string', 'last_message_at (default), unread or created_at.', 'in:last_message_at,unread,created_at'),
                    self::param('sort_order', 'query', 'string', 'desc (default) or asc.', 'in:asc,desc'),
                    ...$page,
                ],
                example: '?status=open&unread_only=1&per_page=20', response: [$conversation], meta: $pageMeta,
                errors: [['status' => 422, 'message' => 'The given data was invalid.']]),

            self::entry('GET', '/conversations/{conversation}', 'Shows one chat with its 20 latest messages, oldest first.',
                params: [$id], response: [...$conversation, 'latest_messages' => [$message]], errors: [$notFound]),

            self::entry('PATCH', '/conversations/{conversation}', 'Marks a chat done or reopens it, and gives it to a staff member (or to no one with null).',
                params: [$id,
                    self::param('status', 'body', 'string', 'open or done.', 'in:open,done'),
                    self::param('handled_by_id', 'body', 'integer', 'Staff id from /agents, or null to unassign.'),
                ],
                example: ['status' => 'done'], response: [...$conversation, 'status' => 'done'],
                errors: [$notFound, ['status' => 422, 'message' => 'Send status or handled_by_id.']]),

            self::entry('GET', '/conversations/{conversation}/messages', 'Lists the messages of one chat, newest first, page by page.',
                params: [$id, ...$page], example: '?per_page=50', response: [$message], meta: $pageMeta, errors: [$notFound]),

            self::entry('POST', '/conversations/{conversation}/messages', 'Sends a text reply to the customer, from the line the chat came in on: a WhatsApp message, or an email in the same thread, with the others on that email in copy. An official WhatsApp number can only reply within 24 hours of the customer\'s last message. With the API key it is signed "AI assistant" and works only if an admin turned on "AI can reply"; it is never retried, so do not send it twice.',
                params: [$id, self::param('text', 'body', 'string', 'The reply.', 'required|max:4096', required: true)],
                example: ['text' => 'Yes, delivery to Shah Alam takes 2 working days.'],
                response: [...$message, 'id' => 902, 'from_us' => true, 'sender' => 'AI assistant', 'sender_phone' => null, 'written_via' => 'ai',
                    'text' => 'Yes, delivery to Shah Alam takes 2 working days.', 'status' => 'sent'],
                errors: [
                    ['status' => 403, 'message' => 'The MCP key can only read. To send messages, turn on "AI can reply" in Settings › AI access.'],
                    ['status' => 422, 'message' => 'This line is not connected to WhatsApp. Scan the QR code in Settings › Lines, then try again.'],
                    $notFound,
                ]),
        ];
    }

    private static function entry(string $method, string $path, string $description, array $params = [], string|array|null $example = null, mixed $response = null, array $meta = [], array $errors = []): array
    {
        $full = self::BASE.$path;

        return [
            'method' => $method,
            'path' => $full,
            'description' => $description,
            'auth' => self::AUTH,
            'params' => $params,
            'request_example' => is_array($example) ? $example : "$method $full".($example ?? ''),
            'response_example' => ['success' => true, 'message' => null, 'data' => $response, 'meta' => (object) $meta],
            'error_examples' => [
                ['status' => 401, 'message' => 'Invalid API key.'],
                ['status' => 429, 'message' => 'Too many requests. Try again shortly.'],
                ...$errors,
            ],
        ];
    }

    private static function param(string $name, string $in, string $type, string $description, ?string $rules = null, bool $required = false): array
    {
        return array_filter(compact('name', 'in', 'type', 'required', 'description', 'rules'), fn ($v) => $v !== null);
    }
}
