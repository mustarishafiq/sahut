import { Head, Link, router, usePage, usePoll } from '@inertiajs/react';
import { Ellipsis } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { CustomerAvatar, StaffAvatar } from '@/components/avatar';
import {
    DeleteTicket,
    DeleteTicketItems,
} from '@/components/chat/delete-ticket';
import { LineDot } from '@/components/chat/line';
import { PRIORITY, PriorityBadge, STATUS } from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import { Choices, FilterChips, FilterPanel } from '@/components/filter-panel';
import { SearchBox } from '@/components/search-box';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { duration, listTime } from '@/lib/chat';
import { t, tn } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
    Device,
    Person,
    TicketChip,
    TicketPriority,
    TicketStatus,
} from '@/types/chat';

type Card = TicketChip & {
    subject: string;
    type: string | null;
    auto: boolean;
    opened_at: string;
    resolved_at: string | null;
    conversation: {
        id: number;
        device_id: number;
        name: string;
        photo: string | null;
        is_group: boolean;
        /** The customer wrote last. */
        unanswered: boolean;
        assignee: Person | null;
    };
};

type Filters = {
    mine: boolean;
    priority: TicketPriority | null;
    type: string | null;
    line: number | null;
    q: string;
};

type Props = {
    columns: Record<TicketStatus, Card[]>;
    counts: Record<TicketStatus, number>;
    mineCount: number;
    resolvedDays: number;
    filters: Filters;
    types: TicketTypes;
    devices: Pick<Device, 'id' | 'name' | 'color'>[];
};

const LIVE = ['columns', 'counts', 'mineCount', 'unreadTotal', 'menuLines'];
const ORDER: TicketStatus[] = ['open', 'waiting', 'resolved'];
const PRIORITIES: TicketPriority[] = ['urgent', 'high', 'normal', 'low'];

/** Each status has a colour, on its sign only: ours to do, theirs, done. */
const SIGN: Record<TicketStatus, string> = {
    open: 'text-(--line-cobalt)',
    waiting: 'text-lamp',
    resolved: 'text-ok',
};

/** What a column means, under its name. */
const HINT: Record<TicketStatus, string> = {
    open: t('We have something to do'),
    waiting: t('The customer has to answer'),
    resolved: t('Done, and the chat is closed'),
};

/** Tickets by where they stand. Drag a card, or use its menu, to move it along. */
export default function Tickets(props: Props) {
    const { counts, filters, types, resolvedDays } = props;
    const devices = new Map(props.devices.map((d) => [d.id, d]));
    const [column, setColumn] = useState<TicketStatus>('open');
    const [dragged, setDragged] = useState<Card | null>(null);
    const [over, setOver] = useState<TicketStatus | null>(null);
    // Cards already shown where they were dropped, until the server has moved them.
    const [moving, setMoving] = useState<Record<number, TicketStatus>>({});
    const [deleting, setDeleting] = useState<{
        id: number;
        block: boolean;
    } | null>(null);
    usePoll(15000, { only: LIVE });

    const all = ORDER.flatMap((s) => props.columns[s]);
    const cards = (status: TicketStatus) => [
        ...all.filter((c) => moving[c.id] === status && c.status !== status),
        ...props.columns[status].filter(
            (c) => (moving[c.id] ?? c.status) === status,
        ),
    ];

    const go = (next: Partial<Filters>) => {
        const f = { ...filters, ...next };
        const p = new URLSearchParams();

        if (f.mine) {
            p.set('mine', '1');
        }

        for (const key of ['type', 'priority', 'line', 'q'] as const) {
            if (f[key]) {
                p.set(key, String(f[key]));
            }
        }

        router.get(
            `/tickets${p.size ? `?${p}` : ''}`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const move = (ticket: Card, status: TicketStatus, undo = false) => {
        const from = ticket.status;

        if (from === status && !undo) {
            return;
        }

        setMoving((m) => ({ ...m, [ticket.id]: status }));
        router.patch(
            `/tickets/${ticket.id}`,
            { status },
            {
                only: LIVE,
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    if (!undo) {
                        toast.success(
                            status === 'resolved'
                                ? t('#:id resolved, and its chat closed.', {
                                      id: ticket.id,
                                  })
                                : t('#:id moved to :column.', {
                                      id: ticket.id,
                                      column: STATUS[status].label,
                                  }),
                            {
                                action: {
                                    label: t('Undo'),
                                    onClick: () => move(ticket, from, true),
                                },
                            },
                        );
                    }
                },
                onError: (errors) =>
                    toast.error(
                        errors.status ??
                            t('Could not move the ticket. Try again.'),
                    ),
                onFinish: () =>
                    setMoving(({ [ticket.id]: _done, ...rest }) => rest),
            },
        );
    };

    const none = ORDER.every((s) => counts[s] === 0);
    const found = ORDER.reduce((sum, s) => sum + counts[s], 0);
    const line = devices.get(filters.line ?? 0);
    const chips = [
        filters.type && {
            name: types[filters.type],
            onRemove: () => go({ type: null }),
        },
        filters.priority && {
            name: PRIORITY[filters.priority].label,
            onRemove: () => go({ priority: null }),
        },
        line && { name: line.name, onRemove: () => go({ line: null }) },
    ].filter((c) => !!c);
    const filtering = chips.length > 0 || filters.mine || filters.q !== '';

    return (
        <>
            <Head title={t('Tickets')} />

            <div className="flex min-h-full flex-1 flex-col px-4 pt-5 pb-6 md:px-6 md:pt-7 lg:min-h-0">
                <header className="flex flex-wrap items-center gap-x-3 gap-y-3">
                    <h1 className="mr-auto text-2xl font-semibold tracking-tight">
                        {t('Tickets')}
                    </h1>
                    <Button
                        variant="outline"
                        aria-pressed={filters.mine}
                        className={cn(
                            'h-10 gap-2 px-3.5 lg:h-9',
                            filters.mine &&
                                'border-primary bg-accent hover:bg-accent',
                        )}
                        onClick={() => go({ mine: !filters.mine })}
                    >
                        {t('Mine')}
                        {props.mineCount > 0 && (
                            <span className="text-muted-foreground tabular-nums">
                                {props.mineCount}
                            </span>
                        )}
                    </Button>
                    <FilterPanel
                        hint={t('Choose which tickets to show.')}
                        active={chips.length}
                        done={
                            found === 0
                                ? t('No tickets match')
                                : tn(
                                      found,
                                      'Show :count ticket',
                                      'Show :count tickets',
                                  )
                        }
                        onClear={() =>
                            go({ type: null, priority: null, line: null })
                        }
                    >
                        <Choices
                            title={t('About')}
                            value={filters.type}
                            options={[
                                [null, t('Anything')],
                                ...Object.entries(types),
                            ]}
                            onPick={(type) => go({ type })}
                        />
                        <Choices
                            title={t('Priority')}
                            value={filters.priority}
                            options={[
                                [null, t('Any')],
                                ...PRIORITIES.map(
                                    (p) => [p, PRIORITY[p].label] as const,
                                ),
                            ]}
                            onPick={(priority) => go({ priority })}
                        />
                        {props.devices.length > 1 && (
                            <Choices
                                title={t('Line')}
                                value={filters.line}
                                options={[
                                    [null, t('All lines')],
                                    ...props.devices.map(
                                        (d) =>
                                            [
                                                d.id,
                                                <>
                                                    <LineDot
                                                        color={d.color}
                                                        className="size-2.5"
                                                    />
                                                    <span className="truncate">
                                                        {d.name}
                                                    </span>
                                                </>,
                                            ] as const,
                                    ),
                                ]}
                                onPick={(id) => go({ line: id })}
                            />
                        )}
                    </FilterPanel>
                    <SearchBox
                        label={t('Search tickets')}
                        placeholder={t('Subject or customer')}
                        className="w-full md:w-64"
                        key={filters.q === '' ? 'empty' : 'set'}
                        value={filters.q}
                        onChange={(q) => go({ q })}
                    />
                </header>

                <Segmented
                    id="ticket-column"
                    label={t('Status')}
                    large
                    className="mt-3 md:hidden"
                    value={column}
                    options={ORDER.map((s) => ({
                        key: s,
                        label: STATUS[s].label,
                        count: counts[s],
                    }))}
                    onChange={setColumn}
                />

                <FilterChips className="mt-3" filters={chips} />

                {none && !filtering ? (
                    <Empty />
                ) : (
                    <div className="mt-4 grid min-h-0 flex-1 gap-3 md:mt-5 md:auto-rows-min md:grid-cols-3 lg:auto-rows-auto lg:gap-4">
                        {ORDER.map((status) => {
                            const list = cards(status);
                            const s = STATUS[status];

                            return (
                                <section
                                    key={status}
                                    aria-label={s.label}
                                    onDragOver={(e) => {
                                        if (dragged) {
                                            e.preventDefault();
                                            setOver(status);
                                        }
                                    }}
                                    onDragLeave={(e) => {
                                        if (
                                            !e.currentTarget.contains(
                                                e.relatedTarget as Node,
                                            )
                                        ) {
                                            setOver(null);
                                        }
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        setOver(null);

                                        if (dragged) {
                                            move(dragged, status);
                                        }

                                        setDragged(null);
                                    }}
                                    className={cn(
                                        'min-h-0 flex-col rounded-2xl transition-colors md:flex md:bg-foreground/[0.035] md:p-2',
                                        column === status ? 'flex' : 'hidden',
                                        over === status &&
                                            dragged?.status !== status &&
                                            'md:bg-primary/12',
                                    )}
                                >
                                    <div className="hidden px-2 pt-1.5 pb-3 md:block">
                                        <h2 className="flex items-center gap-2 font-semibold">
                                            <s.icon
                                                className={cn(
                                                    'size-4',
                                                    SIGN[status],
                                                )}
                                            />
                                            {s.label}
                                            <span className="ml-auto text-sm font-normal text-muted-foreground tabular-nums">
                                                {counts[status]}
                                            </span>
                                        </h2>
                                        <p className="mt-0.5 text-sm text-muted-foreground">
                                            {HINT[status]}
                                        </p>
                                    </div>
                                    <ul className="flex min-h-24 flex-col gap-2 lg:overflow-y-auto lg:rounded-xl">
                                        {list.map((ticket) => (
                                            <motion.li
                                                key={ticket.id}
                                                layout="position"
                                                transition={{ duration: 0.18 }}
                                            >
                                                <TicketCard
                                                    ticket={ticket}
                                                    types={types}
                                                    device={
                                                        devices.size > 1
                                                            ? devices.get(
                                                                  ticket
                                                                      .conversation
                                                                      .device_id,
                                                              )
                                                            : undefined
                                                    }
                                                    dragging={
                                                        dragged?.id ===
                                                        ticket.id
                                                    }
                                                    onDrag={setDragged}
                                                    onMove={(to) =>
                                                        move(ticket, to)
                                                    }
                                                    onDelete={(block) =>
                                                        setDeleting({
                                                            id: ticket.id,
                                                            block,
                                                        })
                                                    }
                                                />
                                            </motion.li>
                                        ))}
                                        {list.length === 0 && (
                                            <li className="grid min-h-24 place-items-center px-4 text-center text-sm text-muted-foreground">
                                                {filtering
                                                    ? t('Nothing found here')
                                                    : t('Nothing here now')}
                                            </li>
                                        )}
                                        {counts[status] > list.length &&
                                            list.length >= 100 && (
                                                <li className="py-2 text-center text-sm text-muted-foreground">
                                                    {t(
                                                        'The first 100 are shown. Search to find the rest.',
                                                    )}
                                                </li>
                                            )}
                                        {status === 'resolved' &&
                                            filters.q === '' && (
                                                <li className="py-2 text-center text-sm text-muted-foreground">
                                                    {t(
                                                        'From the last :count days. Search to find older ones.',
                                                        { count: resolvedDays },
                                                    )}
                                                </li>
                                            )}
                                    </ul>
                                </section>
                            );
                        })}
                    </div>
                )}
            </div>

            {deleting && (
                <DeleteTicket
                    ticketId={deleting.id}
                    block={deleting.block}
                    only={LIVE}
                    onClose={() => setDeleting(null)}
                />
            )}
        </>
    );
}

function TicketCard({
    ticket,
    types,
    device,
    dragging,
    onDrag,
    onMove,
    onDelete,
}: {
    ticket: Card;
    types: TicketTypes;
    device?: Pick<Device, 'color'>;
    dragging: boolean;
    onDrag: (ticket: Card | null) => void;
    onMove: (status: TicketStatus) => void;
    onDelete: (block: boolean) => void;
}) {
    const { conversation: chat } = ticket;
    const done = ticket.status === 'resolved';
    const urgent = ['urgent', 'high'].includes(ticket.priority);

    return (
        <article
            draggable
            onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', `#${ticket.id}`);
                onDrag(ticket);
            }}
            onDragEnd={() => onDrag(null)}
            className={cn(
                'group relative rounded-xl border bg-card p-3.5 transition-[border-color,opacity] hover:border-foreground/20',
                dragging && 'opacity-40',
            )}
        >
            <div className="flex items-center gap-3">
                <CustomerAvatar
                    name={chat.name}
                    photo={chat.photo}
                    group={chat.is_group}
                    line={device?.color}
                    className="size-10 text-sm"
                />
                <div className="min-w-0">
                    <p className="truncate pr-7 text-[0.9375rem] leading-snug">
                        {chat.name}
                    </p>
                    <p className="truncate text-sm text-muted-foreground tabular-nums">
                        #{ticket.id} {ticket.type && types[ticket.type]}
                    </p>
                </div>
            </div>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        aria-label={t('Move or delete ticket #:id', {
                            id: ticket.id,
                        })}
                        className="absolute top-1.5 right-1 z-10 grid size-10 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <Ellipsis className="size-4" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                        {t('Move to')}
                    </DropdownMenuLabel>
                    {ORDER.filter((s) => s !== ticket.status).map((s) => {
                        const { icon: Icon, label } = STATUS[s];

                        return (
                            <DropdownMenuItem
                                key={s}
                                onSelect={() => onMove(s)}
                            >
                                <Icon />
                                {label}
                            </DropdownMenuItem>
                        );
                    })}
                    <DropdownMenuSeparator />
                    <DeleteTicketItems onPick={onDelete} />
                </DropdownMenuContent>
            </DropdownMenu>
            <Link
                href={`/inbox/${chat.id}`}
                draggable={false}
                className={cn(
                    'mt-2.5 line-clamp-2 text-base leading-snug font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring',
                    done && 'text-muted-foreground',
                )}
            >
                {ticket.subject}
            </Link>
            {!done && (urgent || chat.unanswered) && (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                    {urgent && <PriorityBadge priority={ticket.priority} />}
                    {chat.unanswered && (
                        <span className="font-medium text-primary">
                            {t('Not answered')}
                        </span>
                    )}
                </p>
            )}
            <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                {chat.assignee && (
                    <StaffAvatar
                        person={chat.assignee}
                        className="size-6 text-[0.625rem]"
                    />
                )}
                <span className="min-w-0 flex-1 truncate">
                    {chat.assignee?.name ??
                        (done ? t('Resolved') : t('Not taken'))}
                </span>
                <span
                    className="shrink-0 tabular-nums"
                    title={done ? undefined : listTime(ticket.opened_at)}
                >
                    {done
                        ? listTime(ticket.resolved_at)
                        : duration(ticket.opened_at)}
                </span>
            </div>
        </article>
    );
}

function Empty() {
    const { manager } = usePage().props.auth;

    return (
        <div className="grid flex-1 place-items-center py-16 text-center">
            <div className="max-w-md">
                <h2 className="text-lg font-semibold">{t('No tickets yet')}</h2>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    {t(
                        'A ticket is for a request that takes more than one reply, like an order to fix or a parcel to trace. Open one from a chat, or let Sahut open them when a customer uses certain words.',
                    )}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Button asChild>
                        <Link href="/inbox">{t('Open the Inbox')}</Link>
                    </Button>
                    {manager && (
                        <Button asChild variant="outline">
                            <Link href="/settings/auto-tickets">
                                {t('Set up auto-tickets')}
                            </Link>
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
