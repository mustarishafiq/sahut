import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowDownRight,
    ArrowRight,
    ArrowUpRight,
    ChevronDown,
    Minus,
} from 'lucide-react';
import { motion } from 'motion/react';
import { LineChip, LineDot } from '@/components/chat/line';
import type { TicketTypes } from '@/components/chat/ticket';
import {
    BarRow,
    ColumnChart,
    LineChart,
    Spark,
    StackBar,
} from '@/components/reports/charts';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { hue, initials } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Device, TicketPriority } from '@/types/chat';

type Period = 'today' | '7d' | '30d';

type Summary = {
    received: number;
    sent: number;
    new_chats: number;
    first_reply: number | null;
    within_target: number | null;
    waiting: number;
    tickets_opened: number;
    tickets_resolved: number;
};

type Props = {
    filters: { period: Period; line: number | null };
    periods: Record<Period, string>;
    range: { from: string; to: string };
    target: number;
    summary: Summary;
    before: Summary;
    tickets: {
        in_hand: number;
        resolution: number | null;
        first_response: number | null;
        by_type: {
            type: string | null;
            opened: number;
            resolved: number;
            resolution: number | null;
        }[];
        by_priority: Record<TicketPriority, number>;
    };
    team: {
        id: number;
        name: string;
        replies: number;
        first_reply: number | null;
        resolved: number;
        notes: number;
        assigned: number;
    }[];
    lines: (Pick<Device, 'id' | 'name' | 'color'> & {
        received: number;
        sent: number;
        first_reply: number | null;
        waiting: number;
    })[];
    busiest: { hour: number; received: number } | null;
    timeline: {
        at: string;
        received: number;
        sent: number;
        first_reply: number | null;
    }[];
    hours: number[];
    devices: Pick<Device, 'id' | 'name' | 'color'>[];
    ticketTypes: TicketTypes;
};

/** Minutes in words: "under 1 min", "4 min", "1 hr 20 min", "2 days". */
function minutes(m: number | null): string {
    if (m === null) {
        return '—';
    }

    if (m < 1) {
        return 'under 1 min';
    }

    if (m < 60) {
        return `${Math.round(m)} min`;
    }

    if (m < 60 * 24) {
        const h = Math.floor(m / 60);
        const rest = Math.round(m - h * 60);

        return rest ? `${h} hr ${rest} min` : `${h} hr`;
    }

    const d = Math.round(m / 60 / 24);

    return `${d} ${d === 1 ? 'day' : 'days'}`;
}

const hh = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

const PRIORITY: Record<TicketPriority, { label: string; className: string }> = {
    urgent: { label: 'Urgent', className: 'bg-destructive' },
    high: { label: 'High', className: 'bg-destructive/55' },
    normal: { label: 'Normal', className: 'bg-primary/70' },
    low: { label: 'Low', className: 'bg-muted-foreground/40' },
};

const spring = { type: 'spring', stiffness: 520, damping: 38 } as const;

/** How the helpdesk is doing over a period: replies, tickets, people, lines. */
export default function Reports(props: Props) {
    const { filters, periods, summary, before, target, tickets } = props;
    const go = (next: Partial<Props['filters']>) => {
        const f = { ...filters, ...next };
        const p = new URLSearchParams();

        if (f.period !== '7d') {
            p.set('period', f.period);
        }

        if (f.line) {
            p.set('line', String(f.line));
        }

        router.get(
            `/reports${p.size ? `?${p}` : ''}`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const line = props.devices.find((d) => d.id === filters.line);
    const today = filters.period === 'today';
    const previous = today
        ? 'yesterday'
        : `the ${filters.period === '7d' ? '7' : '30'} days before`;
    const short = new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Kuala_Lumpur',
    });
    const long = new Intl.DateTimeFormat('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Kuala_Lumpur',
    });
    const hourOf = new Intl.DateTimeFormat('en-GB', {
        hour: 'numeric',
        hourCycle: 'h23',
        timeZone: 'Asia/Kuala_Lumpur',
    });
    const range =
        short.format(new Date(props.range.from)) +
        (today ? '' : ` – ${short.format(new Date(props.range.to))}`);

    // The timeline's steps, labelled: hours for today, days otherwise.
    const steps = props.timeline.map((s) => {
        const at = new Date(s.at);
        const h = Number(hourOf.format(at));

        return {
            ...s,
            label: today ? String(h).padStart(2, '0') : short.format(at),
            title: today ? `${hh(h)}–${hh(h + 1)}` : long.format(at),
        };
    });
    const every = today ? 3 : steps.length > 10 ? 5 : 1;

    const lines = [...props.lines].sort(
        (a, b) => b.received - a.received || b.sent - a.sent,
    );
    const lineMax = Math.max(0, ...lines.map((l) => l.received));
    const team = [...props.team].sort(
        (a, b) => b.replies - a.replies || b.resolved - a.resolved,
    );
    const teamMax = Math.max(0, ...team.map((u) => u.replies));
    const typeMax = Math.max(0, ...tickets.by_type.map((r) => r.opened));

    return (
        <>
            <Head title="Reports" />

            <div className="mx-auto w-full max-w-[96rem] px-4 py-6 md:px-6 md:py-8">
                <header className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
                            Reports
                        </h1>
                        <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                            {range} · {line ? line.name : 'All lines'}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        {props.devices.length > 1 && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="gap-1.5 text-muted-foreground"
                                    >
                                        {line ? (
                                            <LineChip device={line} />
                                        ) : (
                                            'All lines'
                                        )}
                                        <ChevronDown className="opacity-60" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuRadioGroup
                                        value={String(filters.line ?? '')}
                                        onValueChange={(v) =>
                                            go({ line: v ? Number(v) : null })
                                        }
                                    >
                                        <DropdownMenuRadioItem value="">
                                            All lines
                                        </DropdownMenuRadioItem>
                                        {props.devices.map((d) => (
                                            <DropdownMenuRadioItem
                                                key={d.id}
                                                value={String(d.id)}
                                            >
                                                <LineDot color={d.color} />
                                                {d.name}
                                            </DropdownMenuRadioItem>
                                        ))}
                                    </DropdownMenuRadioGroup>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                        <div
                            role="radiogroup"
                            aria-label="Period"
                            className="flex rounded-lg bg-muted p-0.5"
                        >
                            {(Object.keys(periods) as Period[]).map((key) => (
                                <button
                                    key={key}
                                    role="radio"
                                    aria-checked={filters.period === key}
                                    onClick={() => go({ period: key })}
                                    className={cn(
                                        'relative rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                        filters.period === key &&
                                            'text-foreground',
                                    )}
                                >
                                    {filters.period === key && (
                                        <motion.span
                                            layoutId="reports-period-pill"
                                            transition={spring}
                                            className="absolute inset-0 rounded-md bg-card shadow-[0_1px_2px_rgb(16_24_36/0.08)]"
                                        />
                                    )}
                                    <span className="relative">
                                        {periods[key]}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                </header>

                <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                    <Tile
                        label="First reply"
                        value={summary.first_reply}
                        was={before.first_reply}
                        show={minutes}
                        lowerIsBetter
                        previous={previous}
                        spark={steps.map((s) => s.first_reply)}
                    />
                    <Tile
                        label={`Answered within ${target} min`}
                        value={summary.within_target}
                        was={before.within_target}
                        show={(v) => (v === null ? '—' : `${v}%`)}
                        points
                        previous={previous}
                        meter={summary.within_target}
                    />
                    <Tile
                        label="Messages in"
                        value={summary.received}
                        was={before.received}
                        previous={previous}
                        neutral
                        spark={steps.map((s) => s.received)}
                    />
                    <Tile
                        label="Replies sent"
                        value={summary.sent}
                        was={before.sent}
                        previous={previous}
                        neutral
                        spark={steps.map((s) => s.sent)}
                    />
                    <Tile
                        label="Not answered yet"
                        value={summary.waiting}
                        warn={summary.waiting > 0}
                        footer={
                            summary.waiting > 0 ? (
                                <Link
                                    href="/inbox"
                                    className="inline-flex items-center gap-1 hover:text-foreground"
                                >
                                    Open the Inbox
                                    <ArrowRight className="size-3" />
                                </Link>
                            ) : (
                                'Everyone has had a reply'
                            )
                        }
                    />
                    <Tile
                        label="Tickets resolved"
                        value={summary.tickets_resolved}
                        previous={previous}
                        footer={
                            <Link
                                href="/tickets"
                                className="inline-flex items-center gap-1 hover:text-foreground"
                            >
                                {tickets.in_hand} in hand now
                                <ArrowRight className="size-3" />
                            </Link>
                        }
                    />
                </dl>

                <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
                    <Panel
                        title="Messages"
                        className="xl:col-span-2"
                        legend={
                            <>
                                <Key className="bg-primary/75">Messages in</Key>
                                <Key className="h-0.5 w-3 rounded-none bg-foreground/70">
                                    Replies sent
                                </Key>
                                <span>{today ? 'by hour' : 'by day'}</span>
                            </>
                        }
                    >
                        <ColumnChart
                            points={steps.map((s) => ({
                                label: s.label,
                                title: s.title,
                                bar: s.received,
                                line: s.sent,
                            }))}
                            barLabel="Messages in"
                            lineLabel="Replies sent"
                            every={every}
                        />
                    </Panel>
                    <Panel
                        title="First reply"
                        legend={
                            <>
                                <Key className="bg-primary">On target</Key>
                                <Key className="bg-destructive">Slower</Key>
                                <span>median, min</span>
                            </>
                        }
                    >
                        <LineChart
                            points={steps.map((s) => ({
                                label: s.label,
                                title: s.title,
                                value: s.first_reply,
                            }))}
                            target={target}
                            show={minutes}
                            every={every}
                        />
                    </Panel>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
                    <Panel
                        title="Messages by hour of day"
                        note={
                            props.busiest
                                ? `Busiest ${hh(props.busiest.hour)}–${hh(props.busiest.hour + 1)}`
                                : undefined
                        }
                    >
                        <ColumnChart
                            points={props.hours.map((n, h) => ({
                                label: String(h).padStart(2, '0'),
                                title: `${hh(h)}–${hh(h + 1)}`,
                                bar: n,
                                line: null,
                            }))}
                            barLabel="Messages in"
                            every={6}
                            height="h-40"
                            highlight={props.busiest?.hour}
                        />
                    </Panel>

                    <Panel title="Lines" note="Messages in, busiest first">
                        <ul className="space-y-3.5">
                            {lines.map((l) => (
                                <BarRow
                                    key={l.id}
                                    line={l.color}
                                    label={l.name}
                                    value={l.received}
                                    max={lineMax}
                                    barClassName="bg-(--line)"
                                    note={
                                        l.waiting > 0 && (
                                            <span className="ml-2 text-2xs font-medium text-destructive">
                                                {l.waiting} waiting
                                            </span>
                                        )
                                    }
                                >
                                    <LineDot color={l.color} />
                                </BarRow>
                            ))}
                        </ul>
                        <dl className="mt-5 grid grid-cols-3 gap-3 border-t pt-4 text-center">
                            <MiniFact label="Replies" value={summary.sent} />
                            <MiniFact
                                label="New chats"
                                value={summary.new_chats}
                            />
                            <MiniFact
                                label="First reply"
                                value={minutes(summary.first_reply)}
                            />
                        </dl>
                    </Panel>

                    <Panel
                        title="Tickets"
                        note={`${summary.tickets_opened} opened · ${summary.tickets_resolved} resolved`}
                        className="lg:col-span-2 xl:col-span-1"
                    >
                        <dl className="grid grid-cols-2 gap-3">
                            <div className="rounded-xl bg-muted/60 px-3 py-2.5">
                                <dt className="text-2xs text-muted-foreground">
                                    First response
                                </dt>
                                <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                                    {minutes(tickets.first_response)}
                                </dd>
                            </div>
                            <div className="rounded-xl bg-muted/60 px-3 py-2.5">
                                <dt className="text-2xs text-muted-foreground">
                                    Time to resolve
                                </dt>
                                <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                                    {minutes(tickets.resolution)}
                                </dd>
                            </div>
                        </dl>
                        <h3 className="mt-5 mb-2 text-xs text-muted-foreground">
                            Opened by priority
                        </h3>
                        <StackBar
                            parts={(
                                Object.keys(
                                    tickets.by_priority,
                                ) as TicketPriority[]
                            ).map((p) => ({
                                key: p,
                                label: PRIORITY[p].label,
                                value: tickets.by_priority[p],
                                className: PRIORITY[p].className,
                            }))}
                        />
                        <h3 className="mt-5 mb-2 text-xs text-muted-foreground">
                            Opened by type
                        </h3>
                        {tickets.by_type.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                No tickets in this period.
                            </p>
                        ) : (
                            <ul className="space-y-2.5">
                                {tickets.by_type.map((r) => (
                                    <BarRow
                                        key={r.type ?? 'none'}
                                        label={
                                            r.type
                                                ? props.ticketTypes[r.type]
                                                : 'No type'
                                        }
                                        value={r.opened}
                                        max={typeMax}
                                        barClassName="bg-primary/70"
                                        note={
                                            <span className="ml-2 text-2xs text-muted-foreground">
                                                {r.resolved} resolved
                                            </span>
                                        }
                                    />
                                ))}
                            </ul>
                        )}
                    </Panel>
                </div>

                <Panel
                    title="Team"
                    note="Most replies first"
                    className="mt-3"
                    flush
                >
                    {team.length === 0 ? (
                        <p className="px-4 pb-8 text-center text-sm text-muted-foreground">
                            Nobody replied, resolved a ticket or wrote a note in
                            this period.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[48rem] text-sm">
                                <thead className="text-left text-2xs text-muted-foreground">
                                    <tr>
                                        <th className="py-2 pl-4 font-medium sm:pl-5">
                                            Name
                                        </th>
                                        <th className="w-[32%] pl-3 font-medium">
                                            Replies
                                        </th>
                                        <Th>First reply</Th>
                                        <Th>Tickets resolved</Th>
                                        <Th>Notes</Th>
                                        <Th last>Open chats now</Th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y border-t">
                                    {team.map((u) => (
                                        <tr
                                            key={u.id}
                                            data-who
                                            style={
                                                {
                                                    '--who': hue(u.name),
                                                } as React.CSSProperties
                                            }
                                        >
                                            <td className="py-2.5 pl-4 sm:pl-5">
                                                <span className="flex items-center gap-2.5">
                                                    <span
                                                        aria-hidden
                                                        className="grid size-7 shrink-0 place-items-center rounded-full bg-(--who-soft) text-[0.625rem] font-semibold text-(--who-ink)"
                                                    >
                                                        {initials(u.name)}
                                                    </span>
                                                    <span className="truncate font-medium">
                                                        {u.name}
                                                    </span>
                                                </span>
                                            </td>
                                            <td className="pl-3">
                                                <span className="flex items-center gap-3">
                                                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                                                        <span
                                                            className="block h-full rounded-full bg-(--who-ink)"
                                                            style={{
                                                                width: `${teamMax ? (u.replies / teamMax) * 100 : 0}%`,
                                                            }}
                                                        />
                                                    </span>
                                                    <span className="w-8 text-right tabular-nums">
                                                        {u.replies}
                                                    </span>
                                                </span>
                                            </td>
                                            <Td>{minutes(u.first_reply)}</Td>
                                            <Td>{u.resolved}</Td>
                                            <Td>{u.notes}</Td>
                                            <Td last>{u.assigned}</Td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Panel>
                <p className="mt-3 text-2xs text-muted-foreground">
                    Times are medians, the middle wait, counted around the clock
                    in Malaysia time.
                    {today &&
                        ' Today is compared with yesterday up to the same time.'}{' '}
                    First reply is counted for whoever answered; replies sent
                    from the phone itself are not linked to a person.
                </p>
            </div>
        </>
    );
}

function Panel({
    title,
    note,
    legend,
    className,
    flush = false,
    children,
}: {
    title: string;
    note?: string;
    legend?: React.ReactNode;
    className?: string;
    /** No inner padding: for tables that run edge to edge. */
    flush?: boolean;
    children: React.ReactNode;
}) {
    return (
        <section className={cn('rounded-2xl border bg-card', className)}>
            <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pt-4 pb-3 sm:px-5">
                <h2 className="font-semibold tracking-tight">{title}</h2>
                {legend ? (
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted-foreground">
                        {legend}
                    </span>
                ) : (
                    note && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                            {note}
                        </span>
                    )
                )}
            </header>
            <div className={cn(!flush && 'px-4 pb-5 sm:px-5')}>{children}</div>
        </section>
    );
}

function Key({
    className,
    children,
}: {
    className: string;
    children: React.ReactNode;
}) {
    return (
        <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', className)} />
            {children}
        </span>
    );
}

function MiniFact({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div>
            <dt className="text-2xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-semibold whitespace-nowrap tabular-nums">
                {value}
            </dd>
        </div>
    );
}

function Th({
    last = false,
    children,
}: {
    last?: boolean;
    children: React.ReactNode;
}) {
    return (
        <th
            className={cn(
                'py-2 pl-3 text-right font-medium whitespace-nowrap',
                last && 'pr-4 sm:pr-5',
            )}
        >
            {children}
        </th>
    );
}

function Td({
    last = false,
    children,
}: {
    last?: boolean;
    children: React.ReactNode;
}) {
    return (
        <td
            className={cn(
                'pl-3 text-right whitespace-nowrap tabular-nums',
                last && 'pr-4 sm:pr-5',
            )}
        >
            {children}
        </td>
    );
}

/** One figure for the period: how it moved against the period before, and its trend. */
function Tile({
    label,
    value,
    was,
    show = (v) => (v === null ? '—' : String(v)),
    lowerIsBetter = false,
    points = false,
    previous,
    neutral = false,
    warn = false,
    spark,
    meter,
    footer,
}: {
    label: string;
    value: number | null;
    was?: number | null;
    show?: (v: number | null) => string;
    lowerIsBetter?: boolean;
    /** The value is a percentage: say the change in points. */
    points?: boolean;
    previous?: string;
    /** More or less is neither good nor bad (how many messages came in). */
    neutral?: boolean;
    warn?: boolean;
    spark?: (number | null)[];
    /** A 0–100 bar under the figure. */
    meter?: number | null;
    footer?: React.ReactNode;
}) {
    let change: React.ReactNode = footer;

    if (was !== undefined && footer === undefined) {
        if (value === null || was === null || was === value) {
            change = (
                <span>
                    <Minus className="mr-1 inline size-3 align-[-0.15em]" />
                    {value === was
                        ? `Same as ${previous}`
                        : 'Nothing to compare'}
                </span>
            );
        } else {
            const up = value > was;
            const better = lowerIsBetter ? !up : up;
            const amount = points
                ? `${Math.abs(value - was)} pts`
                : was === 0
                  ? 'from 0'
                  : `${Math.round((Math.abs(value - was) / was) * 100)}%`;
            const Arrow = up ? ArrowUpRight : ArrowDownRight;

            change = (
                <span title={`${show(was)} ${previous}`}>
                    <span
                        className={cn(
                            'font-medium',
                            neutral || better
                                ? 'text-foreground'
                                : 'text-destructive',
                        )}
                    >
                        <Arrow className="mr-0.5 inline size-3.5 align-[-0.2em]" />
                        {amount}
                    </span>{' '}
                    vs {previous}
                </span>
            );
        }
    }

    return (
        <div className="flex min-w-0 flex-col rounded-2xl border bg-card px-4 pt-3.5 pb-3">
            <dt className="truncate text-xs text-muted-foreground">{label}</dt>
            <dd
                className={cn(
                    'mt-1 text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums md:text-[1.75rem]',
                    warn && 'text-destructive',
                )}
            >
                {show(value)}
            </dd>
            <dd className="mt-auto pt-2">
                {spark && (
                    <Spark
                        values={spark}
                        className={warn ? 'text-destructive' : 'text-primary'}
                    />
                )}
                {meter !== undefined && (
                    <div className="mt-6 mb-0.5 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                            className="h-full rounded-full bg-(--ok)"
                            style={{ width: `${meter ?? 0}%` }}
                        />
                    </div>
                )}
                <div className="mt-1.5 truncate text-2xs leading-snug text-muted-foreground">
                    {change}
                </div>
            </dd>
        </div>
    );
}
