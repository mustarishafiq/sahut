import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    CircleCheck,
    Maximize,
    MessageCircle,
    Minimize,
    Reply,
    Ticket,
    WifiOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/avatar';
import { LineDot } from '@/components/chat/line';
import { Stage } from '@/components/live/stage';
import type { Exchange, LiveLine } from '@/components/live/stage';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { duration, minutesSince, minutesText } from '@/lib/chat';
import { dateLocale, t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Person } from '@/types/chat';

type Kind = 'in' | 'out' | 'opened' | 'resolved';

type Happening = {
    key: string;
    kind: Kind;
    at: string;
    id: number;
    device_id: number;
    name: string;
    by: string | null;
    text: string;
};

type Props = {
    span: number;
    spans: number[];
    now: string;
    pulse: string;
    target: number;
    exchanges: Exchange[];
    figures: {
        waiting: number;
        late: number;
        answered: number;
        typical: number | null;
        received: number;
    };
    feed: Happening[];
    team: (Person & {
        open: number;
        waiting: number;
        replied_at: string | null;
    })[];
    lines: LiveLine[];
};

const CHECK_EVERY = 2000;
/** Replied within this many minutes: at work now. */
const ACTIVE = 15;

/**
 * Asks every two seconds whether anything changed and loads the page again only then,
 * and once a minute anyway. Rests while the tab is hidden. False while the server is out of reach.
 */
function usePulse(pulse: string): boolean {
    const [reached, setReached] = useState(true);
    const seen = useRef(pulse);
    const loaded = useRef(0);

    useEffect(() => {
        seen.current = pulse;
        loaded.current = Date.now();
    }, [pulse]);

    useEffect(() => {
        let stop = false;
        let timer = 0;

        const check = async () => {
            if (!document.hidden) {
                try {
                    const res = await fetch('/live/pulse', {
                        headers: { Accept: 'application/json' },
                    });

                    if (!res.ok) {
                        throw new Error(String(res.status));
                    }

                    const next = ((await res.json()) as { pulse: string })
                        .pulse;

                    if (stop) {
                        return;
                    }

                    setReached(true);

                    if (
                        next !== seen.current ||
                        Date.now() - loaded.current > 60000
                    ) {
                        loaded.current = Date.now();
                        router.reload();
                    }
                } catch {
                    if (!stop) {
                        setReached(false);
                    }
                }
            }

            if (!stop) {
                timer = window.setTimeout(check, CHECK_EVERY);
            }
        };

        timer = window.setTimeout(check, CHECK_EVERY);

        return () => {
            stop = true;
            window.clearTimeout(timer);
        };
    }, []);

    return reached;
}

/** The time by the server's clock, a new one every second. */
function useNow(serverNow: string): number {
    const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
    const [now, setNow] = useState(() => Date.now() + offset);

    useEffect(() => {
        const timer = window.setInterval(
            () => setNow(Date.now() + offset),
            1000,
        );

        return () => window.clearInterval(timer);
    }, [offset]);

    return now;
}

/** Fills the screen, for a TV on the wall, and keeps the screen awake meanwhile. */
function useWall(): [boolean, () => void] {
    const [wall, setWall] = useState(false);

    useEffect(() => {
        if (!wall) {
            return;
        }

        let lock: WakeLockSentinel | undefined;
        void navigator.wakeLock
            ?.request('screen')
            .then((l) => (lock = l))
            .catch(() => undefined);

        const left = () => !document.fullscreenElement && setWall(false);
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && setWall(false);
        document.addEventListener('fullscreenchange', left);
        document.addEventListener('keydown', esc);

        return () => {
            void lock?.release();
            document.removeEventListener('fullscreenchange', left);
            document.removeEventListener('keydown', esc);

            if (document.fullscreenElement) {
                void document.exitFullscreen();
            }
        };
    }, [wall]);

    const toggle = useCallback(() => {
        setWall((on) => !on);

        if (!document.fullscreenElement) {
            // Phones without full screen still get the page without the menu.
            void document.documentElement
                .requestFullscreen?.()
                .catch(() => undefined);
        }
    }, []);

    return [wall, toggle];
}

/** The page to keep open: every customer's question grows until somebody answers it. */
export default function Live(props: Props) {
    const { span, spans, target, figures, feed, team, lines } = props;
    const now = useNow(props.now);
    const reached = usePulse(props.pulse);
    const [wall, toggleWall] = useWall();
    const devices = new Map(lines.map((l) => [l.id, l]));

    return (
        <>
            <Head title={t('Live')} />

            <div
                className={cn(
                    'flex w-full flex-col px-4 pt-5 pb-8 md:px-6 md:pt-7 lg:min-h-full',
                    wall &&
                        'fixed inset-0 z-50 overflow-y-auto bg-background lg:p-8',
                )}
            >
                <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
                    <h1 className="text-2xl font-semibold tracking-tight">
                        {t('Live')}
                    </h1>
                    <p
                        role="status"
                        className={cn(
                            'flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium tabular-nums',
                            reached
                                ? 'bg-ok/12 text-ok-ink'
                                : 'bg-destructive/10 text-destructive',
                        )}
                    >
                        {reached ? (
                            <span className="relative grid size-2 place-items-center">
                                <span className="absolute size-2 animate-ping rounded-full bg-ok" />
                                <span className="size-2 rounded-full bg-ok" />
                            </span>
                        ) : (
                            <WifiOff className="size-3.5" />
                        )}
                        {reached
                            ? new Date(now).toLocaleTimeString(dateLocale, {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  second: '2-digit',
                                  hourCycle: 'h23',
                              })
                            : t('Trying to reach the server')}
                    </p>
                    <div className="flex items-center gap-2 max-sm:w-full sm:ml-auto">
                        <Segmented
                            id="live-span"
                            label={t('How far back')}
                            className="max-sm:flex-1 sm:[&>button]:px-3"
                            value={String(span)}
                            options={spans.map((m) => ({
                                key: String(m),
                                label: minutesText(m),
                            }))}
                            onChange={(key) =>
                                router.get(
                                    '/live',
                                    { span: key },
                                    {
                                        preserveState: true,
                                        preserveScroll: true,
                                        replace: true,
                                    },
                                )
                            }
                        />
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={toggleWall}
                            aria-pressed={wall}
                            aria-label={
                                wall ? t('Leave full screen') : t('Full screen')
                            }
                            title={
                                wall ? t('Leave full screen') : t('Full screen')
                            }
                        >
                            {wall ? <Minimize /> : <Maximize />}
                        </Button>
                    </div>
                </header>

                <section
                    aria-label={t('Questions and answers')}
                    className="mt-5 shrink-0 overflow-hidden rounded-2xl border bg-card"
                >
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 pt-4 pb-4 sm:grid-cols-4 sm:px-6 sm:pt-5">
                        <Figure
                            value={figures.waiting}
                            label={
                                figures.late > 0
                                    ? t('waiting, :late over :target min', {
                                          late: figures.late,
                                          target,
                                      })
                                    : t('waiting now')
                            }
                            className={
                                figures.late > 0
                                    ? 'text-destructive'
                                    : figures.waiting > 0
                                      ? 'text-(--line-saffron-ink)'
                                      : 'text-ok-ink'
                            }
                        />
                        <Figure
                            value={figures.answered}
                            label={t('answered')}
                            className="text-ok-ink"
                        />
                        <Figure
                            value={
                                figures.typical === null
                                    ? '–'
                                    : minutesText(figures.typical, true)
                            }
                            label={t('is the usual wait')}
                            className="text-(--line-cobalt)"
                        />
                        <Figure
                            value={figures.received}
                            label={t('messages came in')}
                            className="text-(--line-plum)"
                        />
                    </dl>
                    <Stage
                        exchanges={props.exchanges}
                        lines={lines}
                        now={now}
                        span={span}
                        target={target}
                    />
                </section>

                <div className="mt-5 grid gap-5 lg:min-h-72 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
                    <section
                        aria-label={t('Just happened')}
                        className="relative min-h-80 overflow-hidden rounded-2xl border bg-card max-lg:order-last"
                    >
                        <div className="flex flex-col lg:absolute lg:inset-0">
                            <h2 className="px-5 pt-4 pb-2 font-semibold">
                                {t('Just happened')}
                            </h2>
                            {feed.length > 0 ? (
                                <ul
                                    aria-live="off"
                                    className="min-h-0 flex-1 px-2 pb-2 lg:overflow-y-auto"
                                >
                                    <AnimatePresence initial={false}>
                                        {feed.map((h) => (
                                            <HappeningRow
                                                key={h.key}
                                                happening={h}
                                                line={devices.get(h.device_id)}
                                            />
                                        ))}
                                    </AnimatePresence>
                                </ul>
                            ) : (
                                <p className="px-5 pb-5 text-sm text-muted-foreground">
                                    {t('Messages show here as they come in.')}
                                </p>
                            )}
                        </div>
                    </section>

                    <section className="rounded-2xl border bg-card">
                        <h2 className="px-5 pt-4 pb-1 font-semibold">
                            {t('The team now')}
                        </h2>
                        <ul className="px-5 pb-3">
                            {team.map((p) => (
                                <Teammate key={p.id} person={p} now={now} />
                            ))}
                        </ul>
                    </section>
                </div>
            </div>
        </>
    );
}

function Figure({
    value,
    label,
    className,
}: {
    value: string | number;
    label: string;
    className: string;
}) {
    return (
        <div className="flex flex-col-reverse justify-end">
            <dt className="text-sm leading-snug text-muted-foreground">
                {label}
            </dt>
            <dd
                className={cn(
                    'text-2xl leading-tight font-semibold tracking-tight tabular-nums md:text-[2.25rem]',
                    className,
                )}
            >
                <motion.span
                    key={value}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                    className="inline-block"
                >
                    {value}
                </motion.span>
            </dd>
        </div>
    );
}

const KIND: Record<Kind, { icon: LucideIcon; className: string }> = {
    in: { icon: MessageCircle, className: 'bg-(--line-soft) text-(--line)' },
    out: { icon: Reply, className: 'bg-ok/12 text-ok-ink' },
    opened: {
        icon: Ticket,
        className: 'bg-lamp/18 text-(--line-saffron-ink)',
    },
    resolved: { icon: CircleCheck, className: 'bg-ok/12 text-ok-ink' },
};

function sentence(h: Happening): string {
    const vars = { name: h.name, by: h.by ?? '' };

    if (h.kind === 'in') {
        return h.name;
    }

    if (h.kind === 'out') {
        return h.by ? t(':by answered :name', vars) : t('Reply to :name', vars);
    }

    if (h.kind === 'opened') {
        return h.by
            ? t(':by opened a ticket for :name', vars)
            : t('New ticket for :name', vars);
    }

    return h.by
        ? t(':by resolved the ticket of :name', vars)
        : t('Ticket of :name resolved', vars);
}

function HappeningRow({
    happening: h,
    line,
}: {
    happening: Happening;
    line?: LiveLine;
}) {
    const kind = KIND[h.kind];

    return (
        <motion.li
            layout="position"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            transition={{ type: 'spring', stiffness: 520, damping: 42 }}
            className="overflow-hidden"
        >
            <Link
                href={`/inbox/${h.id}`}
                data-line={line?.color}
                className="flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
            >
                <span
                    className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-full',
                        kind.className,
                    )}
                >
                    <kind.icon className="size-4" strokeWidth={2.2} />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                        <span className="min-w-0 truncate text-sm font-medium">
                            {sentence(h)}
                        </span>
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
                            {minutesSince(h.at) < 1
                                ? t('just now')
                                : duration(h.at)}
                        </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        {line && (
                            <LineDot color={line.color} className="size-1.5" />
                        )}
                        <span className="truncate">{h.text}</span>
                    </span>
                </span>
            </Link>
        </motion.li>
    );
}

function Teammate({ person, now }: { person: Props['team'][0]; now: number }) {
    const { auth } = usePage().props;
    const ago = person.replied_at
        ? (now - new Date(person.replied_at).getTime()) / 60000
        : null;
    const active = ago !== null && ago <= ACTIVE;

    return (
        <li className="flex items-center gap-3 py-2">
            <span className="relative">
                <Avatar name={person.name} />
                {active && (
                    <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-ok ring-2 ring-card" />
                )}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                    {person.id === auth.user.id ? t('You') : person.name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                    {ago === null
                        ? t('No replies in the last day')
                        : ago < 1
                          ? t('Replied just now')
                          : t('Replied :time ago', {
                                time: minutesText(ago, true),
                            })}
                </span>
            </span>
            <span className="shrink-0 text-right text-xs leading-snug text-muted-foreground tabular-nums">
                {person.open > 0 && (
                    <span className="block">
                        {t(':count open', { count: person.open })}
                    </span>
                )}
                {person.waiting > 0 && (
                    <span className="block font-medium text-destructive">
                        {t(':count waiting', { count: person.waiting })}
                    </span>
                )}
            </span>
        </li>
    );
}
