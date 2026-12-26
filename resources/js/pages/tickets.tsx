import { Head, Link, router, usePage, usePoll } from '@inertiajs/react';
import { ChevronDown, Ellipsis, ListFilter, UserRound, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/avatar';
import { LineChip, LineDot } from '@/components/chat/line';
import { PRIORITY, PriorityBadge, STATUS } from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import { SearchBox } from '@/components/search-box';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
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

/** Each status has a colour: ours to do, theirs, done. */
const COLUMN: Record<TicketStatus, { ground: string; icon: string }> = {
    open: { ground: 'md:bg-(--status-open)', icon: 'text-(--line-cobalt)' },
    waiting: { ground: 'md:bg-(--status-waiting)', icon: 'text-lamp' },
    resolved: { ground: 'md:bg-(--status-resolved)', icon: 'text-ok' },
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

    const narrowed = [filters.priority, filters.type, filters.line].filter(
        Boolean,
    ).length;
    const none = ORDER.every((s) => counts[s] === 0);
    const filtering = narrowed > 0 || filters.mine || filters.q !== '';

    return (
        <>
            <Head title={t('Tickets')} />

            <div className="flex min-h-full flex-1 flex-col px-4 pt-5 pb-6 md:px-6 md:pt-7 lg:min-h-0">
                <header className="flex flex-wrap items-center gap-x-3 gap-y-3">
                    <h1 className="mr-auto text-2xl font-semibold tracking-tight">
                        {t('Tickets')}
                    </h1>
                    <Filter
                        filters={filters}
                        types={types}
                        devices={props.devices}
                        count={narrowed}
                        go={go}
                    />
                    <Button
                        variant={filters.mine ? 'secondary' : 'outline'}
                        aria-pressed={filters.mine}
                        className="gap-2"
                        onClick={() => go({ mine: !filters.mine })}
                    >
                        <UserRound className="size-4" />
                        {t('Mine')}
                        {props.mineCount > 0 && (
                            <span className="text-muted-foreground tabular-nums">
                                {props.mineCount}
                            </span>
                        )}
                    </Button>
                    <SearchBox
                        label={t('Search tickets')}
                        placeholder={t('Subject, number or customer')}
                        className="w-full md:w-64"
                        key={filters.q === '' ? 'empty' : 'set'}
                        value={filters.q}
                        onChange={(q) => go({ q })}
                    />
                </header>

                <Segmented
                    id="ticket-column"
                    label={t('Status')}
                    className="mt-4 md:hidden"
                    value={column}
                    options={ORDER.map((s) => ({
                        key: s,
                        label: STATUS[s].label,
                        count: counts[s],
                    }))}
                    onChange={setColumn}
                />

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
                                        'min-h-0 flex-col rounded-2xl transition-colors md:flex md:p-2',
                                        COLUMN[status].ground,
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
                                                    COLUMN[status].icon,
                                                )}
                                            />
                                            {s.label}
                                            <span className="ml-auto text-sm font-normal text-muted-foreground tabular-nums">
                                                {counts[status]}
                                            </span>
                                        </h2>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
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
                                                    device={devices.get(
                                                        ticket.conversation
                                                            .device_id,
                                                    )}
                                                    dragging={
                                                        dragged?.id ===
                                                        ticket.id
                                                    }
                                                    onDrag={setDragged}
                                                    onMove={(to) =>
                                                        move(ticket, to)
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
                                                <li className="py-2 text-center text-xs text-muted-foreground">
                                                    {t(
                                                        'The first 100 are shown. Search to find the rest.',
                                                    )}
                                                </li>
                                            )}
                                        {status === 'resolved' &&
                                            filters.q === '' && (
                                                <li className="py-2 text-center text-xs text-muted-foreground">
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
}: {
    ticket: Card;
    types: TicketTypes;
    device?: Pick<Device, 'name' | 'color'>;
    dragging: boolean;
    onDrag: (ticket: Card | null) => void;
    onMove: (status: TicketStatus) => void;
}) {
    const { conversation: chat } = ticket;
    const done = ticket.status === 'resolved';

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
            <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 pr-7 text-xs text-muted-foreground">
                <span className="tabular-nums">#{ticket.id}</span>
                {ticket.type && <span>{types[ticket.type]}</span>}
                {['urgent', 'high'].includes(ticket.priority) && !done && (
                    <PriorityBadge priority={ticket.priority} />
                )}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            aria-label={t('Move ticket #:id', {
                                id: ticket.id,
                            })}
                            className="absolute top-1.5 right-1.5 z-10 grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            <Link
                href={`/inbox/${chat.id}`}
                draggable={false}
                className={cn(
                    'mt-1 line-clamp-2 leading-snug font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring',
                    done && 'text-muted-foreground',
                )}
            >
                {ticket.subject}
            </Link>
            <div className="mt-3 flex items-center gap-2.5">
                <Avatar name={chat.name} className="size-7 text-2xs" />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm leading-tight">
                        {chat.name}
                    </p>
                    {device && <LineChip device={device} />}
                </div>
                <div className="shrink-0 text-right text-xs leading-tight text-muted-foreground tabular-nums">
                    {done ? (
                        listTime(ticket.resolved_at)
                    ) : (
                        <span title={listTime(ticket.opened_at)}>
                            {duration(ticket.opened_at)}
                        </span>
                    )}
                </div>
            </div>
            <p className="mt-2.5 flex flex-wrap justify-between gap-x-3 gap-y-0.5 border-t pt-2.5 text-xs text-muted-foreground">
                <span>
                    {chat.assignee?.name ??
                        (done ? t('Resolved') : t('Not taken'))}
                </span>
                {!done && chat.unanswered && (
                    <span className="font-medium text-primary">
                        {t('Not answered')}
                    </span>
                )}
            </p>
        </article>
    );
}

/** Type, priority and line in one place: a menu on computers, a panel on phones and tablets. */
function Filter({
    filters,
    types,
    devices,
    count,
    go,
}: {
    filters: Filters;
    types: TicketTypes;
    devices: Props['devices'];
    count: number;
    go: (next: Partial<Filters>) => void;
}) {
    const [open, setOpen] = useState(false);
    const groups: {
        key: 'type' | 'priority' | 'line';
        title: string;
        options: { value: string; label: React.ReactNode }[];
    }[] = [
        {
            key: 'type',
            title: t('About'),
            options: Object.entries(types).map(([value, label]) => ({
                value,
                label,
            })),
        },
        {
            key: 'priority',
            title: t('Priority'),
            options: PRIORITIES.map((value) => ({
                value,
                label: PRIORITY[value].label,
            })),
        },
        ...(devices.length > 1
            ? [
                  {
                      key: 'line' as const,
                      title: t('Line'),
                      options: devices.map((d) => ({
                          value: String(d.id),
                          label: (
                              <>
                                  <LineDot color={d.color} />
                                  {d.name}
                              </>
                          ),
                      })),
                  },
              ]
            : []),
    ];
    const set = (key: string, value: string) =>
        go({
            [key]: value ? (key === 'line' ? Number(value) : value) : null,
        });
    const clear = () => go({ type: null, priority: null, line: null });
    const trigger = (
        <>
            <ListFilter className="size-4" />
            {count > 0
                ? tn(count, ':count filter', ':count filters')
                : t('Filter')}
        </>
    );

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant={count > 0 ? 'secondary' : 'outline'}
                        className="gap-2 max-lg:hidden"
                    >
                        {trigger}
                        <ChevronDown className="size-4 opacity-60" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    {groups.map((g, i) => (
                        <div key={g.key}>
                            {i > 0 && <DropdownMenuSeparator />}
                            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                {g.title}
                            </DropdownMenuLabel>
                            <DropdownMenuRadioGroup
                                value={String(filters[g.key] ?? '')}
                                onValueChange={(v) =>
                                    set(
                                        g.key,
                                        v === String(filters[g.key]) ? '' : v,
                                    )
                                }
                            >
                                {g.options.map((o) => (
                                    <DropdownMenuRadioItem
                                        key={o.value}
                                        value={o.value}
                                    >
                                        {o.label}
                                    </DropdownMenuRadioItem>
                                ))}
                            </DropdownMenuRadioGroup>
                        </div>
                    ))}
                    {count > 0 && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={clear}>
                                <X />
                                {t('Clear filters')}
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                    <Button
                        variant={count > 0 ? 'secondary' : 'outline'}
                        className="gap-2 lg:hidden"
                    >
                        {trigger}
                    </Button>
                </DialogTrigger>
                <DialogContent className="gap-5">
                    <DialogTitle>{t('Filter')}</DialogTitle>
                    <DialogDescription className="sr-only">
                        {t('Choose which tickets to show.')}
                    </DialogDescription>
                    {groups.map((g) => (
                        <div key={g.key}>
                            <h3 className="text-sm text-muted-foreground">
                                {g.title}
                            </h3>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {g.options.map((o) => {
                                    const on =
                                        String(filters[g.key]) === o.value;

                                    return (
                                        <button
                                            key={o.value}
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() =>
                                                set(g.key, on ? '' : o.value)
                                            }
                                            className={cn(
                                                'flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                                on &&
                                                    'border-primary bg-primary text-primary-foreground',
                                            )}
                                        >
                                            {o.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                    <div className="mt-1 flex gap-2">
                        {count > 0 && (
                            <Button
                                variant="outline"
                                className="flex-1"
                                onClick={clear}
                            >
                                {t('Clear filters')}
                            </Button>
                        )}
                        <Button
                            className="flex-1"
                            onClick={() => setOpen(false)}
                        >
                            {t('Show tickets')}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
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
