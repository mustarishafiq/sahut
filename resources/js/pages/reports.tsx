import { Head, Link, router } from '@inertiajs/react';
import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';
import { Avatar } from '@/components/avatar';
import { LineChip, LineDot } from '@/components/chat/line';
import type { TicketTypes } from '@/components/chat/ticket';
import { BarRow, ColumnChart, LineChart } from '@/components/reports/charts';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { minutesText } from '@/lib/chat';
import { dateLocale, t, tn } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Device } from '@/types/chat';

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
    range: { from: string; to: string };
    target: number;
    summary: Summary;
    before: Summary;
    tickets: {
        in_hand: number;
        resolution: number | null;
        by_type: { type: string | null; opened: number }[];
    };
    team: {
        id: number;
        name: string;
        replies: number;
        first_reply: number | null;
        resolved: number;
    }[];
    lines: (Pick<Device, 'id' | 'name' | 'color'> & {
        received: number;
        first_reply: number | null;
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

const hh = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

/** Four questions about a period, each with its answer and the picture behind it. */
export default function Reports(props: Props) {
    const { filters, summary, before, target, tickets, busiest } = props;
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
    const than = today
        ? t('than yesterday')
        : t('than the :count days before', {
              count: filters.period === '7d' ? 7 : 30,
          });
    const zone = { timeZone: 'Asia/Kuala_Lumpur' };
    const short = new Intl.DateTimeFormat(dateLocale, {
        day: 'numeric',
        month: 'short',
        ...zone,
    });
    const long = new Intl.DateTimeFormat(dateLocale, {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        ...zone,
    });
    const hourOf = new Intl.DateTimeFormat('en-GB', {
        hour: 'numeric',
        hourCycle: 'h23',
        ...zone,
    });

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
    const every = today ? 4 : steps.length > 10 ? 7 : 2;

    const team = [...props.team]
        .filter((p) => p.replies + p.resolved > 0)
        .sort((a, b) => b.replies - a.replies || b.resolved - a.resolved);
    const teamMax = Math.max(0, ...team.map((p) => p.replies));
    const types = [...tickets.by_type].sort((a, b) => b.opened - a.opened);
    const typeMax = Math.max(0, ...types.map((r) => r.opened));
    const lines = [...props.lines].sort((a, b) => b.received - a.received);
    const lineMax = Math.max(0, ...lines.map((l) => l.received));
    const hourMax = Math.max(1, ...props.hours);

    return (
        <>
            <Head title={t('Reports')} />

            <div className="mx-auto w-full max-w-[76rem] px-4 pt-5 pb-10 md:px-8 md:pt-8">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-semibold tracking-tight">
                        {t('Reports')}
                    </h1>
                    <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
                        {props.devices.length > 1 && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant={line ? 'secondary' : 'ghost'}
                                        className="gap-2"
                                    >
                                        {line ? (
                                            <LineChip
                                                device={line}
                                                className="text-sm text-foreground"
                                            />
                                        ) : (
                                            t('All lines')
                                        )}
                                        <ChevronDown className="size-4 opacity-60" />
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
                                            {t('All lines')}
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
                        <Segmented
                            id="reports-period"
                            label={t('Period')}
                            className="max-sm:order-first max-sm:w-full sm:[&>button]:px-3"
                            value={filters.period}
                            options={[
                                { key: 'today', label: t('Today') },
                                {
                                    key: '7d',
                                    label: t(':count days', { count: 7 }),
                                },
                                {
                                    key: '30d',
                                    label: t(':count days', { count: 30 }),
                                },
                            ]}
                            onChange={(period) => go({ period })}
                        />
                    </div>
                </header>

                <div className="mt-6 divide-y rounded-2xl border bg-card">
                    <Question
                        ask={t('How fast do we answer?')}
                        answer={minutesText(summary.first_reply)}
                        said={t('Half of customers had an answer by then.')}
                        change={
                            <Change
                                now={summary.first_reply}
                                was={before.first_reply}
                                than={than}
                                better={t('faster')}
                                worse={t('slower')}
                                lowerIsBetter
                            />
                        }
                    >
                        {summary.within_target !== null && (
                            <div className="mb-7">
                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                    <span>
                                        {t(
                                            ':percent% answered within :count min',
                                            {
                                                percent: summary.within_target,
                                                count: target,
                                            },
                                        )}
                                    </span>
                                    {summary.waiting > 0 && (
                                        <Link
                                            href="/"
                                            className="shrink-0 font-medium text-destructive hover:underline"
                                        >
                                            {tn(
                                                summary.waiting,
                                                ':count still waiting',
                                                ':count still waiting',
                                            )}
                                        </Link>
                                    )}
                                </div>
                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                                    <div
                                        className="h-full rounded-full bg-primary"
                                        style={{
                                            width: `${summary.within_target}%`,
                                        }}
                                    />
                                </div>
                            </div>
                        )}
                        {summary.first_reply === null ? (
                            <Nothing />
                        ) : (
                            <LineChart
                                points={steps.map((s) => ({
                                    label: s.label,
                                    title: s.title,
                                    value: s.first_reply,
                                }))}
                                target={target}
                                show={minutesText}
                                every={every}
                                height="h-40"
                            />
                        )}
                    </Question>

                    <Question
                        ask={t('How busy is it?')}
                        answer={summary.received.toLocaleString(dateLocale)}
                        said={t('messages came in, and :count went out.', {
                            count: summary.sent.toLocaleString(dateLocale),
                        })}
                        change={
                            <Change
                                now={summary.received}
                                was={before.received}
                                than={than}
                                better={t('more')}
                                worse={t('fewer')}
                                neutral
                            />
                        }
                    >
                        {summary.received === 0 ? (
                            <Nothing />
                        ) : (
                            <>
                                <ColumnChart
                                    points={steps.map((s) => ({
                                        label: s.label,
                                        title: s.title,
                                        bar: s.received,
                                        line: null,
                                    }))}
                                    barLabel={t('Messages in')}
                                    every={every}
                                    height="h-40"
                                />
                                <div className="mt-7">
                                    <p className="text-sm">
                                        {busiest &&
                                            t(
                                                'Most customers write between :from and :to.',
                                                {
                                                    from: hh(busiest.hour),
                                                    to: hh(busiest.hour + 1),
                                                },
                                            )}
                                    </p>
                                    <div
                                        className="mt-2.5 flex gap-[3px]"
                                        aria-hidden
                                    >
                                        {props.hours.map((n, h) => (
                                            <span
                                                key={h}
                                                title={`${hh(h)}: ${n}`}
                                                className="relative h-7 flex-1 overflow-hidden rounded-[4px] bg-muted"
                                            >
                                                <span
                                                    className="absolute inset-0 bg-primary"
                                                    style={{
                                                        opacity: n / hourMax,
                                                    }}
                                                />
                                            </span>
                                        ))}
                                    </div>
                                    <div
                                        aria-hidden
                                        className="mt-1.5 flex justify-between text-2xs text-muted-foreground tabular-nums"
                                    >
                                        {[0, 6, 12, 18, 24].map((h) => (
                                            <span key={h}>
                                                {h === 24 ? '24:00' : hh(h)}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                {!line && lines.length > 1 && (
                                    <ul className="mt-7 space-y-3">
                                        {lines.map((l) => (
                                            <BarRow
                                                key={l.id}
                                                line={l.color}
                                                label={l.name}
                                                value={l.received}
                                                max={lineMax}
                                                barClassName="bg-(--line)"
                                            >
                                                <LineDot color={l.color} />
                                            </BarRow>
                                        ))}
                                    </ul>
                                )}
                            </>
                        )}
                    </Question>

                    <Question
                        ask={t('Who does the work?')}
                        answer={String(team.length)}
                        said={tn(
                            team.length,
                            'person answered customers.',
                            'people answered customers.',
                        )}
                    >
                        {team.length === 0 ? (
                            <Nothing />
                        ) : (
                            <ul className="space-y-5">
                                {team.map((p) => (
                                    <li
                                        key={p.id}
                                        className="flex items-center gap-3.5"
                                    >
                                        <Avatar name={p.name} />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-baseline justify-between gap-3 text-sm">
                                                <span className="truncate font-medium">
                                                    {p.name}
                                                </span>
                                                <span className="shrink-0 tabular-nums">
                                                    {tn(
                                                        p.replies,
                                                        ':count reply',
                                                        ':count replies',
                                                    )}
                                                </span>
                                            </div>
                                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                                                <div
                                                    className="h-full rounded-full bg-primary"
                                                    style={{
                                                        width: `${teamMax ? (p.replies / teamMax) * 100 : 0}%`,
                                                    }}
                                                />
                                            </div>
                                            <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                                                {[
                                                    p.first_reply !== null &&
                                                        t(
                                                            'Usually answers in :time',
                                                            {
                                                                time: minutesText(
                                                                    p.first_reply,
                                                                ),
                                                            },
                                                        ),
                                                    p.resolved > 0 &&
                                                        tn(
                                                            p.resolved,
                                                            ':count ticket resolved',
                                                            ':count tickets resolved',
                                                        ),
                                                ]
                                                    .filter(Boolean)
                                                    .join(', ')}
                                            </p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Question>

                    <Question
                        ask={t('What do they need?')}
                        answer={String(summary.tickets_opened)}
                        said={tn(
                            summary.tickets_opened,
                            'ticket opened, and :done resolved.',
                            'tickets opened, and :done resolved.',
                            { done: summary.tickets_resolved },
                        )}
                        change={
                            tickets.resolution !== null && (
                                <span className="text-muted-foreground">
                                    {t('Half were resolved within :time.', {
                                        time: minutesText(tickets.resolution),
                                    })}
                                </span>
                            )
                        }
                    >
                        {typeMax === 0 ? (
                            <Nothing />
                        ) : (
                            <ul className="space-y-3">
                                {types.map((r) => (
                                    <BarRow
                                        key={r.type ?? 'none'}
                                        label={
                                            r.type
                                                ? props.ticketTypes[r.type]
                                                : t('No type')
                                        }
                                        value={r.opened}
                                        max={typeMax}
                                    />
                                ))}
                            </ul>
                        )}
                        {tickets.in_hand > 0 && (
                            <Link
                                href="/tickets"
                                className="mt-6 inline-block text-sm font-medium text-primary hover:underline"
                            >
                                {tn(
                                    tickets.in_hand,
                                    ':count ticket still in hand',
                                    ':count tickets still in hand',
                                )}
                            </Link>
                        )}
                    </Question>
                </div>
            </div>
        </>
    );
}

/** A question, its answer in one figure, and the picture behind it. */
function Question({
    ask,
    answer,
    said,
    change,
    children,
}: {
    ask: string;
    answer: string;
    /** Finishes the sentence the figure begins. */
    said: string;
    change?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <section className="grid gap-x-10 gap-y-6 px-4 py-6 sm:px-6 md:grid-cols-[15rem_minmax(0,1fr)] md:py-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:px-8">
            <div>
                <h2 className="font-medium text-muted-foreground">{ask}</h2>
                <p className="mt-2 text-[2rem] leading-none font-semibold tracking-tight tabular-nums">
                    {answer}
                </p>
                <p className="mt-2.5 text-[0.9375rem] leading-snug text-balance">
                    {said}
                </p>
                {change && <p className="mt-2 text-sm">{change}</p>}
            </div>
            <div className="min-w-0">{children}</div>
        </section>
    );
}

/** "20% faster than yesterday", green when that is good news. */
function Change({
    now,
    was,
    than,
    better,
    worse,
    lowerIsBetter = false,
    neutral = false,
}: {
    now: number | null;
    was: number | null;
    than: string;
    /** The word when the change is good (or up, when neutral). */
    better: string;
    worse: string;
    lowerIsBetter?: boolean;
    neutral?: boolean;
}) {
    if (now === null || !was) {
        return null;
    }

    const percent = Math.round((Math.abs(now - was) / was) * 100);

    if (percent === 0) {
        return (
            <span className="text-muted-foreground">
                {t('About the same as before')}
            </span>
        );
    }

    const up = now > was;
    const good = up !== lowerIsBetter;
    const Arrow = up ? ArrowUp : ArrowDown;

    return (
        <span
            className={cn(
                'inline-flex items-start gap-1',
                neutral
                    ? 'text-muted-foreground'
                    : good
                      ? 'text-ok'
                      : 'text-destructive',
            )}
        >
            <Arrow className="mt-0.5 size-4 shrink-0" />
            {percent > 300
                ? t('Much :word :than', { word: good ? better : worse, than })
                : t(':percent% :word :than', {
                      percent,
                      word: good ? better : worse,
                      than,
                  })}
        </span>
    );
}

function Nothing() {
    return (
        <p className="grid min-h-28 place-items-center rounded-xl bg-muted/60 px-4 text-center text-sm text-muted-foreground">
            {t('Nothing in this period.')}
        </p>
    );
}
