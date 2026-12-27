import { Head, Link, router, usePage } from '@inertiajs/react';
import { Check, Clock, Maximize, Minimize, WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, StaffAvatar } from '@/components/avatar';
import { LineChip } from '@/components/chat/line';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { duration, minutesSince, minutesText } from '@/lib/chat';
import { dateLocale, t, tn } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Device, Person } from '@/types/chat';

type Chat = {
    id: number;
    device_id: number;
    name: string;
    is_group: boolean;
    /** Their first message we have not answered; null when nobody waits. */
    since: string | null;
    last_at: string | null;
    assignee: Person | null;
    messages: { id: number; mine: boolean; text: string; failed: boolean }[];
};

type Line = Pick<Device, 'id' | 'name' | 'color'>;

type Props = {
    now: string;
    pulse: string;
    target: number;
    counts: { waiting: number; late: number; talking: number };
    chats: Chat[];
    team: (Person & { waiting: number; replied_at: string | null })[];
    lines: Line[];
};

type View = 'all' | 'waiting' | 'answered';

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

/** The page to keep open: every chat going on, side by side, with its messages as they come. */
export default function Live(props: Props) {
    const { target, counts, chats, team, lines } = props;
    const now = useNow(props.now);
    const reached = usePulse(props.pulse);
    const [wall, toggleWall] = useWall();
    const [view, setView] = useState<View>('all');
    const devices = new Map(lines.map((l) => [l.id, l]));
    const shown = chats.filter(
        (c) => view === 'all' || (view === 'waiting') === (c.since !== null),
    );

    return (
        <>
            <Head title={t('Live')} />

            <div
                className={cn(
                    'w-full px-4 pt-5 pb-8 md:px-6 md:pt-7',
                    wall &&
                        'fixed inset-0 z-50 overflow-y-auto bg-background lg:p-8',
                )}
            >
                <header className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <p
                            role="status"
                            className={cn(
                                'flex items-center gap-2 text-sm font-medium tabular-nums',
                                reached ? 'text-ok-ink' : 'text-destructive',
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
                                ? t('Live, :time', {
                                      time: new Date(now).toLocaleTimeString(
                                          dateLocale,
                                          {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                              second: '2-digit',
                                              hourCycle: 'h23',
                                          },
                                      ),
                                  })
                                : t('Trying to reach the server')}
                        </p>
                        <h1 className="mt-1 text-2xl leading-tight font-semibold tracking-tight text-balance md:text-[2rem]">
                            {counts.waiting > 0
                                ? tn(
                                      counts.waiting,
                                      ':count customer is waiting',
                                      ':count customers are waiting',
                                  )
                                : t('Everyone has an answer')}
                        </h1>
                        {counts.late > 0 && (
                            <p className="mt-1 text-muted-foreground">
                                {t(':count for longer than :target min', {
                                    count: counts.late,
                                    target,
                                })}
                            </p>
                        )}
                    </div>
                    <Button
                        variant="outline"
                        size="icon"
                        className="shrink-0"
                        onClick={toggleWall}
                        aria-pressed={wall}
                        aria-label={
                            wall ? t('Leave full screen') : t('Full screen')
                        }
                        title={wall ? t('Leave full screen') : t('Full screen')}
                    >
                        {wall ? <Minimize /> : <Maximize />}
                    </Button>
                </header>

                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-4">
                    <Segmented
                        id="live-view"
                        label={t('Which chats')}
                        className="w-full sm:w-fit sm:[&>button]:px-3"
                        value={view}
                        options={[
                            { key: 'all', label: t('All') },
                            {
                                key: 'waiting',
                                label: t('Waiting'),
                                count: counts.waiting,
                            },
                            {
                                key: 'answered',
                                label: t('Answered'),
                                count: counts.talking,
                            },
                        ]}
                        onChange={setView}
                    />
                    <ul
                        aria-label={t('The team now')}
                        className="flex flex-wrap gap-2 sm:ml-auto"
                    >
                        {team.map((p) => (
                            <Teammate key={p.id} person={p} now={now} />
                        ))}
                    </ul>
                </div>

                {shown.length > 0 ? (
                    <ul className="mt-5 grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))] sm:gap-4">
                        <AnimatePresence initial={false} mode="popLayout">
                            {shown.map((c) => (
                                <motion.li
                                    key={c.id}
                                    layout="position"
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    transition={{
                                        type: 'spring',
                                        stiffness: 420,
                                        damping: 38,
                                    }}
                                    className="min-w-0"
                                >
                                    <Tile
                                        chat={c}
                                        line={devices.get(c.device_id)}
                                        now={now}
                                        target={target}
                                    />
                                </motion.li>
                            ))}
                        </AnimatePresence>
                    </ul>
                ) : (
                    <p className="mt-5 rounded-2xl border bg-card px-6 py-16 text-center text-muted-foreground">
                        {view === 'waiting'
                            ? t('Nobody is waiting.')
                            : t('Chats show here as messages come in.')}
                    </p>
                )}
            </div>
        </>
    );
}

/** How long, to the second while it is short: "4:07", then "1 hr". */
function ticking(ms: number): string {
    const s = Math.max(0, Math.floor(ms / 1000));

    return s < 3600
        ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
        : minutesText(s / 60, true);
}

function Tile({
    chat,
    line,
    now,
    target,
}: {
    chat: Chat;
    line?: Line;
    now: number;
    target: number;
}) {
    const { auth } = usePage().props;
    const [taking, setTaking] = useState(false);
    const waited = chat.since ? now - new Date(chat.since).getTime() : null;
    const late = waited !== null && waited / 60000 > target;

    return (
        <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-colors hover:border-foreground/25">
            <header className="flex items-center gap-3 px-4 pt-4">
                <Avatar name={chat.name} className="size-10" />
                <div className="min-w-0 flex-1">
                    <h2 className="truncate leading-snug font-semibold">
                        <Link
                            href={`/inbox/${chat.id}`}
                            className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                        >
                            {chat.name}
                        </Link>
                    </h2>
                    {line && <LineChip device={line} />}
                </div>
                {waited !== null ? (
                    <span
                        title={t('Waiting for an answer')}
                        className={cn(
                            'flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums transition-colors duration-500',
                            late
                                ? 'bg-destructive text-white dark:text-background'
                                : 'bg-lamp text-[#3d2b00]',
                        )}
                    >
                        <Clock className="size-3.5" strokeWidth={2.4} />
                        {ticking(waited)}
                    </span>
                ) : (
                    <span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground tabular-nums">
                        {!chat.is_group && (
                            <Check
                                className="size-4 text-ok"
                                strokeWidth={2.6}
                                aria-label={t('Answered')}
                            />
                        )}
                        {chat.last_at &&
                            (minutesSince(chat.last_at) < 1
                                ? t('just now')
                                : duration(chat.last_at))}
                    </span>
                )}
            </header>

            {/* The newest message sits at the bottom. The height fits three messages of two lines. */}
            <div className="mt-3 flex flex-col justify-end gap-1.5 overflow-hidden px-4 sm:h-42">
                <AnimatePresence initial={false}>
                    {chat.messages.map((m) => (
                        <motion.p
                            key={m.id}
                            initial={{ opacity: 0, y: 16, scale: 0.94 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{
                                type: 'spring',
                                stiffness: 520,
                                damping: 34,
                            }}
                            className={cn(
                                'w-fit max-w-[88%] shrink-0 rounded-2xl px-3 py-1.5 text-sm leading-snug',
                                m.mine
                                    ? 'ml-auto rounded-br-md bg-bubble-out'
                                    : 'rounded-bl-md bg-bubble-in',
                                m.failed && 'text-destructive line-through',
                            )}
                        >
                            <span className="line-clamp-2 [overflow-wrap:anywhere]">
                                {m.text}
                            </span>
                        </motion.p>
                    ))}
                </AnimatePresence>
            </div>

            <footer className="mt-3 flex h-12 items-center gap-2 border-t px-4 text-sm text-muted-foreground">
                {chat.assignee ? (
                    <>
                        <StaffAvatar
                            person={chat.assignee}
                            className="size-6 text-[0.5625rem]"
                        />
                        <span className="truncate">
                            {chat.assignee.id === auth.user.id
                                ? t('You')
                                : chat.assignee.name}
                        </span>
                    </>
                ) : (
                    <>
                        <span>{t('Not taken')}</span>
                        {chat.since && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="relative z-10 ml-auto"
                                disabled={taking}
                                onClick={() =>
                                    router.patch(
                                        `/conversations/${chat.id}`,
                                        { assigned_user_id: auth.user.id },
                                        {
                                            preserveScroll: true,
                                            preserveState: true,
                                            onStart: () => setTaking(true),
                                            onFinish: () => setTaking(false),
                                        },
                                    )
                                }
                            >
                                {t('Take')}
                            </Button>
                        )}
                    </>
                )}
            </footer>
        </article>
    );
}

/** A face: the green light says they replied lately, the number how many wait for them. */
function Teammate({ person, now }: { person: Props['team'][0]; now: number }) {
    const ago = person.replied_at
        ? (now - new Date(person.replied_at).getTime()) / 60000
        : null;
    const active = ago !== null && ago <= ACTIVE;
    const label = [
        person.name,
        ago === null
            ? t('No replies in the last day')
            : ago < 1
              ? t('Replied just now')
              : t('Replied :time ago', { time: minutesText(ago, true) }),
        person.waiting > 0 && t(':count waiting', { count: person.waiting }),
    ]
        .filter(Boolean)
        .join('. ');

    return (
        <li title={label} className="relative">
            <span className="sr-only">{label}</span>
            <StaffAvatar
                person={person}
                className={cn(!active && 'opacity-50')}
            />
            {active && (
                <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-ok ring-2 ring-background" />
            )}
            {person.waiting > 0 && (
                <span
                    aria-hidden
                    className="absolute -top-1 -right-1 min-w-4.5 rounded-full bg-destructive px-1 text-center text-[0.6875rem] leading-4.5 font-semibold text-white tabular-nums ring-2 ring-background dark:text-background"
                >
                    {person.waiting}
                </span>
            )}
        </li>
    );
}
