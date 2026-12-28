export type LineColor =
    | 'cobalt'
    | 'teal'
    | 'plum'
    | 'ember'
    | 'moss'
    | 'rose'
    | 'lagoon'
    | 'saffron';

export type DeviceStatus =
    | 'not_linked'
    | 'connecting'
    | 'qr'
    | 'open'
    | 'reconnecting'
    | 'stopped'
    | 'logged_out'
    /** An official number or mailbox that cannot connect; last_error says why. */
    | 'error';

/** A number linked by QR code, an official number on Meta's API, or a mailbox. */
export type Channel = 'whatsapp' | 'whatsapp_cloud' | 'email';

export type Device = {
    id: number;
    channel: Channel;
    /** The mailbox's address. */
    address: string | null;
    last_error: string | null;
    /** Lines page only: how it is connected, without secrets. */
    connection?: {
        external_id: string;
        waba_id?: string;
        provider?: 'gmail' | 'imap' | 'microsoft';
        sender_name?: string | null;
        username?: string;
        imap_host?: string;
        imap_port?: number | string;
        smtp_host?: string;
        smtp_port?: number | string;
        tenant_id?: string;
        client_id?: string;
    } | null;
    name: string;
    color: LineColor;
    phone: string | null;
    wa_name: string | null;
    status: DeviceStatus;
    linked_at: string | null;
    offline_since: string | null;
    ticket_rule_id: number | null;
    ticket_rule_name?: string | null;
    auto_ticket_enabled: boolean;
    open_count?: number;
    /** Lines page only: when the last message came in or went out. */
    last_message_at?: string | null;
    /** Lines page only: [hour in UTC as "Y-m-d H", received, sent] over the last 15 days. */
    activity?: [string, number, number][];
};

export type DeviceLive = Device & { qr: string | null; error: string | null };

export type Person = { id: number; name: string };

export type ConversationRow = {
    id: number;
    device_id: number;
    name: string;
    /** The customer's picture, where the team added one. */
    photo: string | null;
    phone: string | null;
    email: string | null;
    /** Email threads only. */
    subject: string | null;
    is_group: boolean;
    /** The WhatsApp group id (…@g.us) for group chats, which automations send to. */
    group_id: string | null;
    status: 'open' | 'done';
    unread: number;
    assignee: Person | null;
    last_at: string | null;
    preview: string | null;
    preview_from_me: boolean;
    labels: Label[];
    /** The ticket being worked on in this chat, if any. */
    ticket: TicketChip | null;
};

export type TicketStatus = 'open' | 'waiting' | 'resolved';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';
export type TicketChip = {
    id: number;
    status: TicketStatus;
    priority: TicketPriority;
};
export type Ticket = TicketChip & {
    subject: string;
    type: string | null;
    opened_at: string;
    opened_by: string | null;
    auto?: boolean;
    rule_name?: string | null;
    matched_keyword?: string | null;
    first_response_at: string | null;
    resolved_at: string | null;
    resolved_by: string | null;
};

/** A label staff put on chats, coloured from its name (hue()). */
export type Label = { id: number; name: string };

/** An internal note: staff only, never sent to WhatsApp. */
export type Note = {
    id: number;
    body: string;
    at: string;
    author: Person | null;
    mine: boolean;
};

export type Bubble = {
    id: number;
    from_me: boolean;
    type: string;
    body: string | null;
    quoted: string | null;
    sender: string | null;
    media: {
        url: string | null;
        mime: string | null;
        name: string | null;
        size: number | null;
    } | null;
    /** WhatsApp reactions on this message, one per person ("You" for our side). */
    reactions: { emoji: string; by: string | null }[];
    /** Whether a reply can quote it (WhatsApp gave us its key). */
    quotable: boolean;
    /** Emails only. */
    email: {
        from: string | null;
        to: string[];
        cc: string[];
        subject: string | null;
        history: string | null;
    } | null;
    status: 'received' | 'sent' | 'delivered' | 'read' | 'failed' | 'pending';
    error: string | null;
    at: string;
};

export type ReplyInfo = {
    /** Official WhatsApp: when free replies end. */
    reply_until: string | null;
    /** Email: who the reply goes to. */
    reply_to: { to: string | null; cc: string[] } | null;
};

export type ActiveConversation = Omit<ConversationRow, 'ticket'> &
    ReplyInfo & {
        messages: Bubble[];
        notes: Note[];
        /** Open or waiting; else the last one resolved, so it can be reopened. */
        ticket: Ticket | null;
        /** Who is asking; null for group chats. */
        requester: RequesterInfo | null;
    };

export type RequesterProfile = {
    name: string | null;
    company: string | null;
    address: string | null;
    note: string | null;
    photo: string | null;
    updated_at: string | null;
    updated_by: string | null;
};

/** A customer as the panel beside a chat shows them, matched by phone number or email address. */
export type RequesterInfo = {
    phone: string | null;
    email: string | null;
    profile: RequesterProfile | null;
    first_seen: string | null;
    ticket_count: number;
    tickets: (TicketChip & {
        subject: string;
        type: string | null;
        opened_at: string;
        conversation_id: number;
    })[];
    chats: {
        id: number;
        device_id: number;
        status: 'open' | 'done';
        last_at: string | null;
        preview: string | null;
    }[];
};

export type LineAlertRow = {
    id: number;
    kind: 'offline' | 'online' | 'gateway_down' | 'gateway_up' | 'test';
    message: string;
    channel: 'whatsapp' | 'telegram' | 'none';
    via: string | null;
    error: string | null;
    at: string;
};

export type AlertSettings = {
    it_whatsapp: string | null;
    telegram_chat_id: string | null;
    /** Where the bot token comes from; the token itself never reaches the page. */
    telegram_token: 'settings' | 'env' | 'none';
    grace_minutes: number;
    recent: LineAlertRow[];
};

/** One line of Settings › System check. */
export type SystemCheckItem = {
    label: string;
    status: 'ok' | 'warn' | 'fail' | 'off';
    detail: string;
    fix: string | null;
};

export type SystemCheckGroup = { title: string; items: SystemCheckItem[] };

/** A reusable auto-ticket rule configured in Settings › Auto-tickets. */
export type TicketRule = {
    id: number;
    name: string;
    enabled: boolean;
    direct_enabled: boolean;
    group_enabled: boolean;
    keywords: string[];
    mention_aliases: string[];
    default_priority: TicketPriority;
    default_type: string | null;
    auto_detect_type: boolean;
    auto_detect_priority: boolean;
    device_ids: number[];
    tickets_count: number;
};

/** A sender whose messages never open a ticket by themselves. */
export type TicketBlock = {
    id: number;
    sender: string;
    name: string | null;
    blocked_at: string;
    blocked_by: string | null;
};

/** What the Lines page shows about where alerts go. */
export type AlertSummary = {
    it_whatsapp: string | null;
    telegram: boolean;
    grace_minutes: number;
};
