import { Head, Link, router, useForm, usePoll } from '@inertiajs/react';
import {
    ArrowLeft,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock,
    Lock,
    MessagesSquare,
    Paperclip,
    Reply as ReplyIcon,
    RotateCcw,
    X,
    Search,
    SendHorizontal,
    TicketCheck,
    UserRound,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    ReplyBlocked,
    ReplyRecipients,
    useWindowClosed,
} from '@/components/chat/channel';
import { asEmails, EmailCard } from '@/components/chat/email';
import type { EmailItem } from '@/components/chat/email';
import { LineChip } from '@/components/chat/line';
import { quoteMessage, quoteOf, useQuote } from '@/components/chat/outbox';
import { Reactions } from '@/components/chat/reactions';
import { RequesterDetails } from '@/components/chat/requester';
import {
    MicButton,
    RecordingBar,
    useVoiceRecorder,
} from '@/components/chat/voice';
import {
    PRIORITY,
    PriorityBadge,
    PriorityMenu,
    STATUS,
    StatusMenu,
    TicketNumber,
} from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    clockTime,
    dayLabel,
    duration,
    hue,
    initials,
    listTime,
} from '@/lib/chat';
import { cn } from '@/lib/utils';
import type {
    Bubble,
    ConversationRow,
    Device,
    Note,
    Person,
    ReplyInfo,
    RequesterInfo,
    Ticket,
    TicketPriority,
} from '@/types/chat';

type View = 'active' | 'open' | 'waiting' | 'resolved' | 'all';

type Row = Ticket & {
    updated_at: string;
    conversation: {
        id: number;
        device_id: number;
        name: string;
        assignee: Person | null;
    };
};

type Selected = {
    ticket: Ticket & { updated_at: string };
    conversation: ConversationRow & ReplyInfo;
    requester: RequesterInfo | null;
    notes: Note[];
    messages: Bubble[];
};

type Filters = {
    view: View;
    priority: TicketPriority | null;
    type: string | null;
    q: string;
};

type Props = {
    tickets: {
        data: Row[];
        total: number;
        from: number | null;
        to: number | null;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    counts: {
        open: number;
        waiting: number;
        urgent: number;
        resolved_today: number;
    };
    filters: Filters;
    types: TicketTypes;
    devices: Device[];
    users: Person[];
    selected: Selected | null;
};

/** What the page reloads while it is open, so new messages and status changes show up. */
const LIVE = ['tickets', 'counts', 'selected'];

const spring = { type: 'spring', stiffness: 520, damping: 38 } as const;

function query(f: Filters, ticket?: number | null): string {
    const p = new URLSearchParams();

    if (f.view !== 'active') {
        p.set('view', f.view);
    }

    if (f.priority) {
        p.set('priority', f.priority);
    }

    if (f.type) {
        p.set('type', f.type);
    }

    if (f.q) {
        p.set('q', f.q);
    }

    if (ticket) {
        p.set('ticket', String(ticket));
    }

    const s = p.toString();

    return s ? `?${s}` : '';
}

/** Tickets: a list to pick from on the left, and the picked ticket worked on the right. */
export default function Tickets(props: Props) {
    const { tickets, filters, selected } = props;
    const byId = useMemo(
        () => new Map(props.devices.map((d) => [d.id, d])),
        [props.devices],
    );
    const current = selected?.ticket.id ?? null;

    usePoll(5000, { only: LIVE });

    const go = (next: Partial<Filters>) =>
        router.get(
            `/tickets${query({ ...filters, ...next }, current)}`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

    // On a wide screen, open the first ticket so the right side is never empty.
    useEffect(() => {
        const first = tickets.data[0];

        if (
            !selected &&
            first &&
            window.matchMedia('(min-width: 48rem)').matches
        ) {
            router.get(
                `/tickets${query(filters, first.id)}`,
                {},
                { preserveState: true, preserveScroll: true, replace: true },
            );
        }
        // Only when the list or the pick changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selected?.ticket.id, tickets.data[0]?.id]);

    return (
        <>
            <Head
                title={
                    selected
                        ? `#${selected.ticket.id} ${selected.ticket.subject}`
                        : 'Tickets'
                }
            />
            <div className="flex h-full min-h-0 flex-1">
                <aside
                    className={cn(
                        'flex w-full min-w-0 flex-col border-r bg-card md:w-[22rem] md:shrink-0 lg:w-[26rem]',
                        selected && 'hidden md:flex',
                    )}
                >
                    <ListHeader {...props} go={go} />
                    <TicketList {...props} byId={byId} current={current} />
                </aside>

                <section
                    className={cn(
                        'min-w-0 flex-1 flex-col overflow-hidden',
                        selected ? 'flex' : 'hidden md:flex',
                    )}
                >
                    {selected ? (
                        <Detail
                            key={selected.ticket.id}
                            s={selected}
                            line={byId.get(selected.conversation.device_id)}
                            devices={byId}
                            users={props.users}
                            types={props.types}
                            backHref={`/tickets${query(filters)}`}
                        />
                    ) : (
                        <NothingPicked empty={tickets.data.length === 0} />
                    )}
                </section>
            </div>
        </>
    );
}

function ListHeader({
    counts,
    filters,
    types,
    go,
}: Props & { go: (next: Partial<Filters>) => void }) {
    const [q, setQ] = useState(filters.q);
    const first = useRef(true);

    useEffect(() => {
        if (first.current) {
            first.current = false;

            return;
        }

        const t = setTimeout(() => go({ q }), 300);

        return () => clearTimeout(t);
        // Only the typed text triggers a search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    const inHand = counts.open + counts.waiting;
    const views: { key: View; label: string; count?: number }[] = [
        { key: 'active', label: 'In hand', count: inHand },
        { key: 'open', label: 'Open', count: counts.open },
        { key: 'waiting', label: 'Waiting', count: counts.waiting },
        { key: 'resolved', label: 'Resolved' },
        { key: 'all', label: 'All' },
    ];

    return (
        <div className="border-b px-4 pt-5">
            <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight">
                    Tickets
                </h1>
                {counts.urgent > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-2xs font-medium text-destructive tabular-nums">
                        {counts.urgent} high or urgent
                    </span>
                )}
                <div className="-mr-2 ml-auto flex items-center">
                    <Filter
                        label="Priority"
                        value={filters.priority ?? ''}
                        options={(
                            Object.keys(PRIORITY) as TicketPriority[]
                        ).map((p) => [p, PRIORITY[p].label])}
                        onChange={(v) =>
                            go({
                                priority: (v || null) as TicketPriority | null,
                            })
                        }
                    />
                    <Filter
                        label="Type"
                        value={filters.type ?? ''}
                        options={Object.entries(types)}
                        onChange={(v) => go({ type: v || null })}
                    />
                </div>
            </div>

            <label className="relative mt-3 block">
                <span className="sr-only">
                    Search by number, subject or name
                </span>
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search tickets"
                    className="h-9 w-full rounded-lg bg-muted pr-3 pl-9 text-sm placeholder:text-muted-foreground focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
                />
            </label>

            <div
                role="tablist"
                aria-label="Tickets to show"
                className="-mx-2 mt-2 flex overflow-x-auto"
            >
                {views.map((v) => {
                    const on = filters.view === v.key;

                    return (
                        <button
                            key={v.key}
                            role="tab"
                            aria-selected={on}
                            onClick={() => go({ view: v.key })}
                            className={cn(
                                'relative flex shrink-0 items-center gap-1.5 rounded-md px-1.5 pt-2 pb-3 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                on && 'text-foreground',
                            )}
                        >
                            {v.label}
                            {v.count !== undefined && v.count > 0 && (
                                <span
                                    className={cn(
                                        'rounded-full px-1.5 text-2xs leading-4 tabular-nums',
                                        on
                                            ? 'bg-foreground text-background'
                                            : 'bg-foreground/[0.08]',
                                    )}
                                >
                                    {v.count}
                                </span>
                            )}
                            {on && (
                                <motion.span
                                    layoutId="tickets-view-line"
                                    transition={spring}
                                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground"
                                />
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

function TicketList({
    tickets,
    filters,
    byId,
    current,
}: Props & { byId: Map<number, Device>; current: number | null }) {
    if (tickets.data.length === 0) {
        return (
            <div className="grid flex-1 place-items-center px-8 text-center">
                <div>
                    <TicketCheck className="mx-auto size-8 text-muted-foreground/60" />
                    <p className="mt-3 font-medium">
                        {filters.q || filters.priority || filters.type
                            ? 'No tickets match.'
                            : filters.view === 'active'
                              ? 'Nothing in hand.'
                              : 'No tickets here.'}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Open a ticket from a chat in the Inbox when a request
                        needs following through.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <>
            <ul className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2">
                {tickets.data.map((t) => {
                    const line = byId.get(t.conversation.device_id);
                    const on = t.id === current;
                    const waiting = t.status === 'waiting';
                    const resolved = t.status === 'resolved';
                    const pressing =
                        !resolved &&
                        (t.priority === 'urgent' || t.priority === 'high');
                    const late = t.status === 'open' && !t.first_response_at;

                    return (
                        <li key={t.id}>
                            <Link
                                href={`/tickets${query(filters, t.id)}`}
                                preserveState
                                preserveScroll
                                aria-current={on ? 'page' : undefined}
                                data-line={line?.color ?? 'cobalt'}
                                className={cn(
                                    'relative flex gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                    on &&
                                        'bg-primary/[0.08] hover:bg-primary/[0.08]',
                                )}
                            >
                                {on && (
                                    <motion.span
                                        layoutId="ticket-picked"
                                        transition={spring}
                                        aria-hidden
                                        className="absolute top-3 bottom-3 left-0 w-[3px] rounded-full bg-primary"
                                    />
                                )}
                                <Who
                                    name={t.conversation.name}
                                    className={cn(
                                        'size-9 text-xs',
                                        resolved && 'opacity-60',
                                    )}
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-baseline gap-2">
                                        <span
                                            className={cn(
                                                'truncate text-sm font-semibold',
                                                (waiting || resolved) &&
                                                    'font-medium text-muted-foreground',
                                            )}
                                        >
                                            {t.subject}
                                        </span>
                                        <span
                                            className="ml-auto shrink-0 text-2xs text-muted-foreground tabular-nums"
                                            title={`Opened ${new Date(t.opened_at).toLocaleString()}`}
                                        >
                                            {shortAge(
                                                resolved && t.resolved_at
                                                    ? t.resolved_at
                                                    : t.opened_at,
                                            )}
                                        </span>
                                    </div>
                                    <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                                        {pressing && (
                                            <PriorityBadge
                                                priority={t.priority}
                                                className="shrink-0"
                                            />
                                        )}
                                        {waiting && (
                                            <Clock className="size-3.5 shrink-0 text-lamp" />
                                        )}
                                        <TicketNumber
                                            ticket={t}
                                            className="shrink-0"
                                        />
                                        <span aria-hidden>·</span>
                                        <span className="truncate">
                                            {t.conversation.name}
                                        </span>
                                        {late && (
                                            <span
                                                className="ml-auto size-2 shrink-0 rounded-full bg-destructive"
                                                title="No reply yet"
                                            />
                                        )}
                                        {!late && t.conversation.assignee && (
                                            <span
                                                title={`Assigned to ${t.conversation.assignee.name}`}
                                                className="ml-auto grid size-5 shrink-0 place-items-center rounded-full bg-foreground/[0.08] text-[0.5625rem] font-semibold"
                                            >
                                                {initials(
                                                    t.conversation.assignee
                                                        .name,
                                                )}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        </li>
                    );
                })}
            </ul>

            {(tickets.prev_page_url || tickets.next_page_url) && (
                <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
                    <span className="tabular-nums">
                        {tickets.from}–{tickets.to} of {tickets.total}
                    </span>
                    <div className="flex gap-1">
                        {tickets.prev_page_url && (
                            <Button
                                asChild
                                variant="ghost"
                                size="sm"
                                className="h-7"
                            >
                                <Link
                                    href={tickets.prev_page_url}
                                    preserveScroll
                                >
                                    <ChevronLeft /> Newer
                                </Link>
                            </Button>
                        )}
                        {tickets.next_page_url && (
                            <Button
                                asChild
                                variant="ghost"
                                size="sm"
                                className="h-7"
                            >
                                <Link
                                    href={tickets.next_page_url}
                                    preserveScroll
                                >
                                    Older <ChevronRight />
                                </Link>
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}

function NothingPicked({ empty }: { empty: boolean }) {
    return (
        <div className="thread-wall grid flex-1 place-items-center px-8 text-center">
            <div>
                <span className="mx-auto grid size-14 place-items-center rounded-2xl border bg-card text-muted-foreground">
                    <TicketCheck className="size-6" />
                </span>
                <p className="mt-4 font-medium">
                    {empty ? 'All clear.' : 'Pick a ticket.'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                    {empty
                        ? 'No tickets in this view.'
                        : 'Its chat, notes and requester show here.'}
                </p>
            </div>
        </div>
    );
}

/** The picked ticket: what it is, its chat and notes, and who asked. */
function Detail({
    s,
    line,
    devices,
    users,
    types,
    backHref,
}: {
    s: Selected;
    line: Device | undefined;
    devices: Map<number, Device>;
    users: Person[];
    types: TicketTypes;
    backHref: string;
}) {
    const { ticket: t, conversation: c } = s;
    const resolved = t.status === 'resolved';
    const options = { preserveScroll: true, preserveState: true, only: LIVE };
    const patch = (
        data: Partial<Pick<Ticket, 'status' | 'priority' | 'type'>>,
    ) => router.patch(`/tickets/${t.id}`, data, options);
    const assign = (id: number | null) =>
        router.patch(
            `/conversations/${c.id}`,
            { assigned_user_id: id },
            options,
        );
    const StatusIcon = STATUS[t.status].icon;

    return (
        <div
            data-line={line?.color ?? 'cobalt'}
            className="flex min-h-0 flex-1"
        >
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="border-b bg-card px-4 py-4 md:px-7">
                    <div className="flex items-center gap-2">
                        <Button
                            asChild
                            variant="ghost"
                            size="icon"
                            className="-ml-2 size-8 md:hidden"
                        >
                            <Link href={backHref} aria-label="Back to tickets">
                                <ArrowLeft />
                            </Link>
                        </Button>
                        <TicketNumber ticket={t} className="text-sm" />
                        <PriorityMenu
                            value={t.priority}
                            onChange={(priority) => patch({ priority })}
                        >
                            <button
                                type="button"
                                className="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                aria-label={`Priority: ${PRIORITY[t.priority].label}`}
                            >
                                <PriorityBadge priority={t.priority} />
                            </button>
                        </PriorityMenu>
                        <span
                            className="hidden min-w-0 truncate text-xs text-muted-foreground sm:inline"
                            title={
                                t.auto
                                    ? `Opened automatically${t.rule_name ? ` by ${t.rule_name}` : ''}${t.matched_keyword ? ` (keyword: "${t.matched_keyword}")` : ''}`
                                    : undefined
                            }
                        >
                            opened {listTime(t.opened_at)}
                            {t.opened_by
                                ? ` by ${t.opened_by}`
                                : t.auto
                                  ? ` · Auto${t.matched_keyword ? ` ("${t.matched_keyword}")` : ''}`
                                  : ''}
                        </span>
                        <div className="ml-auto flex shrink-0 items-center gap-2">
                            <Button asChild variant="outline" size="sm">
                                <Link href={`/inbox/${c.id}`}>
                                    <MessagesSquare />
                                    <span className="hidden sm:inline">
                                        Open chat
                                    </span>
                                </Link>
                            </Button>
                            {resolved ? (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => patch({ status: 'open' })}
                                >
                                    <RotateCcw /> Reopen
                                </Button>
                            ) : (
                                <Button
                                    size="sm"
                                    onClick={() =>
                                        patch({ status: 'resolved' })
                                    }
                                >
                                    <Check /> Resolve
                                </Button>
                            )}
                        </div>
                    </div>

                    <h2 className="mt-2 text-lg leading-snug font-semibold tracking-tight text-balance md:text-xl">
                        {t.subject}
                    </h2>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <StatusMenu
                            value={t.status}
                            onChange={(status) => patch({ status })}
                        >
                            <Prop label="Status">
                                <StatusIcon
                                    className={cn(
                                        'size-3.5',
                                        t.status === 'waiting' && 'text-lamp',
                                    )}
                                />
                                {STATUS[t.status].label}
                            </Prop>
                        </StatusMenu>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Prop label="Type">
                                    {t.type ? types[t.type] : 'Not set'}
                                </Prop>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                    Type
                                </DropdownMenuLabel>
                                <DropdownMenuRadioGroup
                                    value={t.type ?? ''}
                                    onValueChange={(v) =>
                                        patch({ type: v || null })
                                    }
                                >
                                    {Object.entries(types).map(
                                        ([key, label]) => (
                                            <DropdownMenuRadioItem
                                                key={key}
                                                value={key}
                                            >
                                                {label}
                                            </DropdownMenuRadioItem>
                                        ),
                                    )}
                                </DropdownMenuRadioGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Prop label="Assigned">
                                    {c.assignee ? (
                                        <>
                                            <Who
                                                name={c.assignee.name}
                                                className="size-4 text-[0.5rem]"
                                            />
                                            {c.assignee.name}
                                        </>
                                    ) : (
                                        <>
                                            <UserRound className="size-3.5" />
                                            No one
                                        </>
                                    )}
                                </Prop>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                align="start"
                                className="min-w-52"
                            >
                                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                    Assign to
                                </DropdownMenuLabel>
                                <DropdownMenuRadioGroup
                                    value={String(c.assignee?.id ?? '')}
                                    onValueChange={(v) =>
                                        assign(v ? Number(v) : null)
                                    }
                                >
                                    {users.map((u) => (
                                        <DropdownMenuRadioItem
                                            key={u.id}
                                            value={String(u.id)}
                                        >
                                            {u.name}
                                        </DropdownMenuRadioItem>
                                    ))}
                                    <DropdownMenuRadioItem value="">
                                        No one
                                    </DropdownMenuRadioItem>
                                </DropdownMenuRadioGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {line && (
                            <span className="inline-flex h-7 items-center gap-1.5 rounded-lg border bg-card px-2 text-xs">
                                <span className="text-muted-foreground">
                                    Line
                                </span>
                                <LineChip device={line} />
                            </span>
                        )}

                        <ReplyState t={t} />
                    </div>
                </header>

                <Thread s={s} line={line} />
            </div>

            {s.requester && (
                <aside
                    aria-label="Requester"
                    className="hidden w-80 shrink-0 overflow-x-hidden overflow-y-auto border-l bg-card xl:block"
                >
                    <RequesterDetails
                        key={`${c.id}-${s.requester.profile?.updated_at}`}
                        conversationId={c.id}
                        chatName={c.name}
                        requester={s.requester}
                        devices={devices}
                        types={types}
                        only={LIVE}
                    />
                </aside>
            )}
        </div>
    );
}

/** A labelled control in the detail header: "Status  Open ⌄". */
function Prop({
    label,
    children,
    ...rest
}: {
    label: string;
    children: React.ReactNode;
} & React.ComponentProps<'button'>) {
    return (
        <button
            type="button"
            {...rest}
            className="inline-flex h-7 items-center gap-1.5 rounded-lg border bg-card px-2 text-xs transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:bg-foreground/[0.06]"
        >
            <span className="text-muted-foreground">{label}</span>
            <span className="inline-flex items-center gap-1 font-medium">
                {children}
            </span>
            <ChevronDown className="size-3 text-muted-foreground" />
        </button>
    );
}

/** Whether the requester has had an answer, and how fast. */
function ReplyState({ t }: { t: Ticket }) {
    if (t.status === 'resolved' && t.resolved_at) {
        return (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-ok/10 px-2 text-xs font-medium text-ok">
                <Check className="size-3.5" />
                Took {between(t.opened_at, t.resolved_at)}
                {t.resolved_by && ` · ${t.resolved_by}`}
            </span>
        );
    }

    if (t.first_response_at) {
        return (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-foreground/[0.05] px-2 text-xs text-muted-foreground">
                First reply in {between(t.opened_at, t.first_response_at)}
            </span>
        );
    }

    return (
        <span className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/[0.06] px-2 text-xs font-medium text-destructive">
            <Clock className="size-3.5" />
            No reply yet · {duration(t.opened_at)}
        </span>
    );
}

type Item =
    | { kind: 'msg'; m: Bubble; at: string }
    | { kind: 'email'; e: EmailItem; at: string }
    | { kind: 'note'; n: Note; at: string };

/** The chat and the team's notes, by time, with a box to answer or add a note. */
function Thread({ s, line }: { s: Selected; line: Device | undefined }) {
    const scroller = useRef<HTMLDivElement>(null);
    const byEmail = line?.channel === 'email';
    const items = useMemo<Item[]>(
        () =>
            [
                ...(byEmail
                    ? asEmails(s.messages).map((e) => ({
                          kind: 'email' as const,
                          e,
                          at: e.m.at,
                      }))
                    : s.messages.map((m) => ({
                          kind: 'msg' as const,
                          m,
                          at: m.at,
                      }))),
                ...s.notes.map((n) => ({
                    kind: 'note' as const,
                    n,
                    at: n.at,
                })),
            ].sort(
                (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
            ),
        [s.messages, s.notes, byEmail],
    );
    const last = `${items.at(-1)?.at}-${items.length}`;

    useLayoutEffect(() => {
        const el = scroller.current;

        if (el) {
            el.scrollTop = el.scrollHeight;
        }
    }, [last]);

    return (
        <>
            <div
                ref={scroller}
                className={cn(
                    'min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-7',
                    byEmail ? 'bg-background' : 'thread-wall',
                )}
            >
                {items.length === 0 && (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                        No messages in this chat yet.
                    </p>
                )}
                <ol className="mx-auto flex max-w-3xl flex-col gap-1.5">
                    {items.map((it, i) => {
                        const d = dayLabel(it.at);
                        const head = i === 0 || dayLabel(items[i - 1].at) !== d;

                        return (
                            <li
                                key={`${it.kind}-${it.kind === 'msg' ? it.m.id : it.kind === 'email' ? it.e.m.id : it.n.id}`}
                            >
                                {head && (
                                    <p className="my-3 text-center text-2xs font-medium text-muted-foreground">
                                        {d}
                                    </p>
                                )}
                                {it.kind === 'email' ? (
                                    <EmailCard item={it.e} />
                                ) : it.kind === 'msg' ? (
                                    <Bubbled
                                        m={it.m}
                                        group={s.conversation.is_group}
                                        onReply={() =>
                                            quoteMessage(
                                                s.conversation.id,
                                                quoteOf(it.m),
                                            )
                                        }
                                    />
                                ) : (
                                    <NoteRow n={it.n} />
                                )}
                            </li>
                        );
                    })}
                </ol>
            </div>
            <Reply
                info={s.conversation}
                conversationId={s.conversation.id}
                line={line}
            />
        </>
    );
}

function Bubbled({
    m,
    group,
    onReply,
}: {
    m: Bubble;
    group: boolean;
    onReply: () => void;
}) {
    const mine = m.from_me;
    const mime = m.media?.mime ?? '';
    const attachment = m.media
        ? mime.startsWith('image/')
            ? 'Photo'
            : mime.startsWith('audio/')
              ? 'Voice note'
              : mime.startsWith('video/')
                ? 'Video'
                : (m.media.name ?? 'File')
        : null;

    return (
        <div
            className={cn(
                'group/msg flex items-center gap-1.5',
                mine ? 'justify-end' : 'justify-start',
            )}
        >
            <div
                className={cn(
                    'relative max-w-[min(32rem,82%)] rounded-2xl px-3 py-2 text-sm leading-relaxed shadow-[0_1px_1px_rgb(16_24_36/0.06)]',
                    m.reactions.length > 0 && 'mb-3',
                    mine
                        ? 'rounded-tr-md bg-bubble-out'
                        : 'rounded-tl-md bg-bubble-in',
                    m.status === 'failed' && 'ring-1 ring-destructive/50',
                )}
            >
                {(group || mine) && m.sender && (
                    <p
                        className={cn(
                            'mb-0.5 text-xs font-semibold',
                            mine ? 'text-(--line)' : 'text-muted-foreground',
                        )}
                    >
                        {m.sender}
                    </p>
                )}
                {m.quoted && (
                    <blockquote className="mb-1.5 line-clamp-3 rounded-lg border-l-[3px] border-(--line) bg-foreground/[0.04] px-2.5 py-1.5 text-muted-foreground">
                        {m.quoted}
                    </blockquote>
                )}
                {attachment &&
                    (m.media?.url ? (
                        <a
                            href={m.media.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                        >
                            <Paperclip className="size-3.5" />
                            {attachment}
                        </a>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                            <Paperclip className="size-3.5" />
                            {attachment}
                        </span>
                    ))}
                {m.body && (
                    <span className="block break-words whitespace-pre-wrap">
                        {m.body}
                    </span>
                )}
                <span className="mt-0.5 block text-right text-2xs text-muted-foreground tabular-nums">
                    {m.status === 'failed'
                        ? `Not sent${m.error ? `: ${m.error}` : ''} · `
                        : ''}
                    {clockTime(m.at)}
                </span>
                {m.reactions.length > 0 && (
                    <Reactions list={m.reactions} mine={mine} />
                )}
            </div>
            {m.quotable && (
                <button
                    type="button"
                    onClick={onReply}
                    title="Reply"
                    aria-label="Reply to this message"
                    className={cn(
                        'grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground opacity-0 transition-opacity group-hover/msg:opacity-100 hover:bg-foreground/[0.07] hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        mine && '-order-1',
                    )}
                >
                    <ReplyIcon className="size-4" />
                </button>
            )}
        </div>
    );
}

function NoteRow({ n }: { n: Note }) {
    return (
        <div className="mx-auto my-1.5 w-full max-w-xl rounded-xl border border-lamp/35 bg-lamp/[0.08] px-3.5 py-2 text-sm">
            <p className="flex items-center gap-1.5 text-2xs text-muted-foreground">
                <Lock className="size-3 text-lamp" />
                Note by {n.author?.name ?? 'someone'} · {clockTime(n.at)}
            </p>
            <p className="mt-0.5 leading-relaxed whitespace-pre-wrap">
                {n.body}
            </p>
        </div>
    );
}

/** Answer the requester, or leave a note for the team. Files and @mentions live in the chat. */
function Reply({
    info,
    conversationId,
    line,
}: {
    info: ReplyInfo;
    conversationId: number;
    line: Device | undefined;
}) {
    const [mode, setMode] = useState<'reply' | 'note'>('reply');
    const reply = useForm<{ text: string; quote_id: number | null }>({
        text: '',
        quote_id: null,
    });
    const quote = useQuote(conversationId);
    const note = useForm({ body: '' });
    const noting = mode === 'note';
    const email = line?.channel === 'email';
    const closed = useWindowClosed(info);
    const connected = line?.status === 'open' && !closed;
    const value = noting ? note.data.body : reply.data.text;
    const busy = noting ? note.processing : reply.processing;
    const error = noting ? note.errors.body : reply.errors.text;
    const box = useRef<HTMLTextAreaElement>(null);
    const [voiceError, setVoiceError] = useState<string | null>(null);
    // A finished recording goes out at once as a voice note, quoting what the reply box quotes.
    const voice = useVoiceRecorder((file) => {
        setVoiceError(null);
        router.post(
            `/conversations/${conversationId}/messages`,
            { text: '', file, voice: 1, quote_id: quote?.id ?? null },
            {
                forceFormData: true,
                preserveScroll: true,
                preserveState: true,
                only: LIVE,
                onSuccess: () => quoteMessage(conversationId, null),
                onError: (errors) =>
                    setVoiceError(
                        errors.text ??
                            errors.file ??
                            'The voice note was not sent.',
                    ),
            },
        );
    });
    const stopRecording = voice.cancel;
    const recording = !noting && voice.recording;
    const canRecordHere = !noting && !email && connected && value.trim() === '';

    // A recording belongs to the chat it was started in: opening another throws it away.
    useEffect(() => stopRecording, [conversationId, stopRecording]);

    // Choosing Reply on a message brings the cursor here.
    useEffect(() => {
        if (quote) {
            setMode('reply');
            requestAnimationFrame(() => box.current?.focus());
        }
    }, [quote]);

    useLayoutEffect(() => {
        const el = box.current;

        if (el) {
            el.style.height = 'auto';
            el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
        }
    }, [value]);

    const send = () => {
        if (busy || value.trim() === '') {
            return;
        }

        const options = {
            preserveScroll: true,
            preserveState: true,
            only: LIVE,
        };

        if (noting) {
            note.post(`/conversations/${conversationId}/notes`, {
                ...options,
                onSuccess: () => note.reset(),
            });
        } else {
            reply.transform((data) => ({
                ...data,
                quote_id: quote?.id ?? null,
            }));
            reply.post(`/conversations/${conversationId}/messages`, {
                ...options,
                onSuccess: () => {
                    reply.reset();
                    quoteMessage(conversationId, null);
                },
            });
        }
    };

    return (
        <div className="border-t bg-card px-4 pt-2 pb-3 md:px-7">
            <div className="mx-auto max-w-3xl">
                <div className="mb-2 flex items-center gap-1">
                    {(
                        [
                            ['reply', 'Reply', SendHorizontal],
                            ['note', 'Note', Lock],
                        ] as const
                    ).map(([key, label, Icon]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => {
                                voice.cancel();
                                setMode(key);
                                requestAnimationFrame(() =>
                                    box.current?.focus(),
                                );
                            }}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                mode === key &&
                                    (key === 'note'
                                        ? 'bg-lamp/15 text-foreground'
                                        : 'bg-foreground/[0.07] text-foreground'),
                            )}
                        >
                            <Icon
                                className={cn(
                                    'size-3.5',
                                    key === 'note' &&
                                        mode === key &&
                                        'text-lamp',
                                )}
                            />
                            {label}
                        </button>
                    ))}
                    <span className="ml-auto hidden truncate text-2xs text-muted-foreground md:block">
                        {noting
                            ? 'Only your team sees notes'
                            : line && connected
                              ? `From ${line.name} · ${email ? 'Ctrl or ⌘ + Enter' : 'Enter'} sends`
                              : ''}
                    </span>
                </div>

                {!noting && connected && quote && (
                    <div className="mb-2 flex items-center gap-2 rounded-xl border-l-[3px] border-(--line) bg-foreground/[0.05] px-3 py-2 text-sm">
                        <ReplyIcon className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-(--line)">
                                Replying to {quote.sender ?? 'message'}
                            </span>
                            <span className="block truncate text-muted-foreground">
                                {quote.text}
                            </span>
                        </span>
                        <button
                            type="button"
                            onClick={() => quoteMessage(conversationId, null)}
                            className="rounded-md p-0.5 text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground"
                            aria-label="Cancel reply"
                        >
                            <X className="size-4" />
                        </button>
                    </div>
                )}

                {!noting && connected && <ReplyRecipients info={info} />}

                {!noting && !connected ? (
                    <ReplyBlocked
                        device={line}
                        conversationId={conversationId}
                        only={LIVE}
                        onNote={() => setMode('note')}
                    />
                ) : recording ? (
                    <RecordingBar voice={voice} />
                ) : (
                    <div
                        className={cn(
                            'flex items-end gap-1.5 rounded-2xl border p-1.5 transition-[box-shadow,border-color]',
                            noting
                                ? 'border-lamp/40 bg-lamp/[0.06] focus-within:ring-3 focus-within:ring-lamp/20'
                                : 'bg-background focus-within:border-(--line)/50 focus-within:ring-3 focus-within:ring-(--line)/15',
                        )}
                    >
                        <textarea
                            ref={box}
                            rows={1}
                            value={value}
                            onChange={(e) =>
                                noting
                                    ? note.setData('body', e.target.value)
                                    : reply.setData('text', e.target.value)
                            }
                            onKeyDown={(e) => {
                                if (e.key === 'Escape' && quote) {
                                    quoteMessage(conversationId, null);

                                    return;
                                }

                                if (
                                    e.key === 'Enter' &&
                                    (email && !noting
                                        ? e.ctrlKey || e.metaKey
                                        : !e.shiftKey) &&
                                    !e.nativeEvent.isComposing
                                ) {
                                    e.preventDefault();
                                    send();
                                }
                            }}
                            placeholder={
                                noting
                                    ? 'Write a note for your team'
                                    : `Reply from ${line?.name ?? 'this line'}`
                            }
                            aria-label={noting ? 'Note' : 'Message'}
                            className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-snug placeholder:text-muted-foreground focus-visible:outline-none"
                        />
                        {canRecordHere ? (
                            <MicButton voice={voice} />
                        ) : (
                            <Button
                                type="button"
                                size="icon"
                                onClick={send}
                                disabled={busy || value.trim() === ''}
                                aria-label={noting ? 'Add note' : 'Send'}
                                className={cn(
                                    'shrink-0 rounded-xl',
                                    noting
                                        ? 'bg-lamp text-[#2b1d00] hover:bg-lamp/90'
                                        : 'bg-(--line) text-white hover:bg-(--line)/90',
                                )}
                            >
                                {noting ? <Check /> : <SendHorizontal />}
                            </Button>
                        )}
                    </div>
                )}

                {(error || (!noting && (voice.error ?? voiceError))) && (
                    <p
                        role="alert"
                        className="px-2 pt-1.5 text-sm text-destructive"
                    >
                        {error || voice.error || voiceError}
                    </p>
                )}
            </div>
        </div>
    );
}

/** A person, in their own colour. */
function Who({ name, className }: { name: string; className?: string }) {
    return (
        <span
            aria-hidden
            data-who
            style={{ '--who': hue(name) } as React.CSSProperties}
            className={cn(
                'grid shrink-0 place-items-center rounded-full bg-(--who-soft) font-semibold text-(--who-ink)',
                className,
            )}
        >
            {initials(name)}
        </span>
    );
}

/** "42m", "3h", "2d": how long ago, as short as a list row needs. */
function shortAge(iso: string): string {
    const minutes = Math.max(
        0,
        Math.round((Date.now() - new Date(iso).getTime()) / 60000),
    );

    if (minutes < 1) {
        return 'now';
    }

    if (minutes < 60) {
        return `${minutes}m`;
    }

    if (minutes < 60 * 24) {
        return `${Math.round(minutes / 60)}h`;
    }

    return `${Math.round(minutes / 60 / 24)}d`;
}

/** How long it took from one moment to another, in words. */
function between(from: string, to: string): string {
    const minutes = Math.max(
        1,
        Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000),
    );

    if (minutes < 60) {
        return `${minutes} min`;
    }

    if (minutes < 60 * 24) {
        return `${Math.round(minutes / 60)} hr`;
    }

    const days = Math.round(minutes / 60 / 24);

    return `${days} ${days === 1 ? 'day' : 'days'}`;
}

function Filter({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: string;
    options: [string, string][];
    onChange: (value: string) => void;
}) {
    const chosen = options.find(([key]) => key === value);

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="sm"
                    className={cn(
                        'gap-1 text-muted-foreground',
                        chosen && 'bg-foreground/[0.06] text-foreground',
                    )}
                >
                    {chosen ? chosen[1] : label}
                    <ChevronDown className="opacity-60" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
                    <DropdownMenuRadioItem value="">
                        Any {label.toLowerCase()}
                    </DropdownMenuRadioItem>
                    {options.map(([key, text]) => (
                        <DropdownMenuRadioItem key={key} value={key}>
                            {text}
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
