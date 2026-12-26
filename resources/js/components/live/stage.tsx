import { Link } from '@inertiajs/react';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { useLayoutEffect, useRef, useState } from 'react';
import { LineDot } from '@/components/chat/line';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { clockTime, hue, initials, minutesText } from '@/lib/chat';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { LineColor } from '@/types/chat';

/** One question and, once somebody replied, its answer. */
export type Exchange = {
    id: number;
    device_id: number;
    name: string;
    start: string;
    end: string | null;
    by: string | null;
};

export type LiveLine = {
    id: number;
    name: string;
    color: LineColor;
    channel: string;
    linked: boolean;
    online: boolean;
};

/** Room right of the "now" line, for the faces of those still waiting. */
const EDGE = 26;
const ROW = 32;
const FACE = 26;
const MAX_ROWS = 7;
/** Minutes between the times written under the lanes. */
const STEPS: Record<number, number> = { 30: 5, 60: 10, 180: 30 };

type Placed = Exchange & { left: number; right: number; row: number };

/** Puts bars that would touch on separate rows, those still waiting on top. */
function place(
    list: Exchange[],
    x: (iso: string) => number,
    nowX: number,
): { placed: Placed[]; rows: number; hidden: number } {
    const ends: number[] = [];
    const placed: Placed[] = [];
    let hidden = 0;
    const order = [...list.filter((e) => !e.end), ...list.filter((e) => e.end)];

    for (const e of order) {
        const left = Math.max(
            0,
            Math.min(x(e.start), e.end ? nowX - FACE : nowX - FACE / 2),
        );
        const right = e.end
            ? Math.max(left + FACE, Math.min(x(e.end), nowX))
            : nowX + FACE / 2;
        // Each row is a list of what is on it; look for the first with room.
        let row = 0;

        while (
            placed.some(
                (p) =>
                    p.row === row && left < p.right + 6 && p.left < right + 6,
            )
        ) {
            row++;
        }

        if (row >= MAX_ROWS) {
            hidden++;
            continue;
        }

        ends[row] = right;
        placed.push({ ...e, left, right, row });
    }

    return { placed, rows: Math.max(1, ends.length), hidden };
}

/**
 * A lane for each line. Time runs to the right and ends at "now": a customer's question starts a bar
 * that grows until it is answered, so the ones still touching "now" are the ones still waiting.
 */
export function Stage({
    exchanges,
    lines,
    now,
    span,
    target,
}: {
    exchanges: Exchange[];
    lines: LiveLine[];
    now: number;
    span: number;
    target: number;
}) {
    const track = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);

    useLayoutEffect(() => {
        const el = track.current;

        if (!el) {
            return;
        }

        const measure = () => setWidth(el.clientWidth);
        measure();
        const watch = new ResizeObserver(measure);
        watch.observe(el);

        return () => watch.disconnect();
    }, []);

    const nowX = width - EDGE;
    const from = now - span * 60000;
    const x = (iso: string) =>
        ((new Date(iso).getTime() - from) / (span * 60000)) * nowX;
    const step = (STEPS[span] ?? 10) * (width < 480 ? 2 : 1) * 60000;
    const ticks: number[] = [];

    for (let at = Math.ceil(from / step) * step; at < now; at += step) {
        ticks.push(at);
    }

    const shown = lines.filter(
        (l) => l.linked || exchanges.some((e) => e.device_id === l.id),
    );

    if (shown.length === 0) {
        return (
            <p className="border-t px-6 py-12 text-center text-muted-foreground">
                {t('Link a line and its chats show here.')}{' '}
                <Link
                    href="/settings/lines"
                    className="font-medium text-primary hover:underline"
                >
                    {t('Open lines')}
                </Link>
            </p>
        );
    }

    return (
        <div className="px-3 pb-3 sm:px-6 sm:pb-4">
            <ul className="flex flex-col gap-2">
                {shown.map((line, i) => {
                    const { placed, rows, hidden } = place(
                        width
                            ? exchanges.filter((e) => e.device_id === line.id)
                            : [],
                        x,
                        nowX,
                    );
                    const down = line.linked && !line.online;

                    return (
                        <li
                            key={line.id}
                            data-line={line.color}
                            className="md:flex md:items-stretch md:gap-4"
                        >
                            <div className="flex items-center gap-2 px-1 pb-1 text-sm md:w-24 md:shrink-0 md:px-0 md:pb-0 lg:w-28">
                                <LineDot
                                    color={line.color}
                                    className="size-2.5"
                                />
                                <span className="min-w-0">
                                    <span className="block truncate font-medium">
                                        {line.name}
                                    </span>
                                    {down && (
                                        <span className="block text-xs text-destructive">
                                            {t('Disconnected')}
                                        </span>
                                    )}
                                </span>
                                {hidden > 0 && (
                                    <span className="ml-auto text-xs text-muted-foreground">
                                        {t('+:count more', { count: hidden })}
                                    </span>
                                )}
                            </div>
                            <div
                                ref={i === 0 ? track : undefined}
                                className={cn(
                                    'relative min-w-0 flex-1 overflow-hidden rounded-xl bg-(--line-wash) transition-[height] duration-300',
                                    down && 'opacity-60 grayscale',
                                )}
                                style={{ height: rows * ROW + 12 }}
                            >
                                {width > 0 &&
                                    ticks.map((at) => (
                                        <span
                                            key={at}
                                            aria-hidden
                                            className="absolute inset-y-0 w-px bg-foreground/[0.06]"
                                            style={{
                                                left:
                                                    ((at - from) /
                                                        (span * 60000)) *
                                                    nowX,
                                            }}
                                        />
                                    ))}
                                {width > 0 && (
                                    <span
                                        aria-hidden
                                        className="absolute inset-y-0 w-0.5 bg-(--line)/45"
                                        style={{ left: nowX - 1 }}
                                    />
                                )}
                                {placed.map((e) => (
                                    <Bar
                                        key={`${e.id}-${e.start}`}
                                        exchange={e}
                                        now={now}
                                        target={target}
                                    />
                                ))}
                            </div>
                        </li>
                    );
                })}
            </ul>
            <div className="md:flex md:gap-4" aria-hidden>
                <div className="hidden shrink-0 md:block md:w-24 lg:w-28" />
                <div className="relative h-6 min-w-0 flex-1 text-xs text-muted-foreground tabular-nums">
                    {width > 0 &&
                        ticks
                            .map((at) => ({
                                at,
                                left: ((at - from) / (span * 60000)) * nowX,
                            }))
                            .filter(({ left }) => left > 16 && left < nowX - 52)
                            .map(({ at, left }) => (
                                <span
                                    key={at}
                                    className="absolute top-1.5 -translate-x-1/2"
                                    style={{ left }}
                                >
                                    {clockTime(new Date(at).toISOString())}
                                </span>
                            ))}
                    <span className="absolute top-1.5 right-0 font-medium text-foreground">
                        {t('Now')}
                    </span>
                </div>
            </div>
        </div>
    );
}

/** How long, to the second while it is short: "4:07", then "1 hr 12 min". */
function ticking(ms: number): string {
    const s = Math.max(0, Math.floor(ms / 1000));

    return s < 3600
        ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
        : minutesText(s / 60, s >= 36000);
}

function Bar({
    exchange: e,
    now,
    target,
}: {
    exchange: Placed;
    now: number;
    target: number;
}) {
    const waited =
        (e.end ? new Date(e.end).getTime() : now) - new Date(e.start).getTime();
    const minutes = Math.max(0, waited / 60000);
    const late = minutes > target;
    const width = e.right - e.left;
    const summary = e.end
        ? e.by
            ? t(':by answered in :time', {
                  by: e.by,
                  time: minutesText(minutes),
              })
            : t('Answered in :time', { time: minutesText(minutes) })
        : e.by
          ? t('Waiting :time, with :by', {
                by: e.by,
                time: minutesText(minutes),
            })
          : t('Waiting :time, not taken', { time: minutesText(minutes) });

    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Link
                    href={`/inbox/${e.id}`}
                    aria-label={`${e.name}. ${summary}`}
                    className="group absolute rounded-full focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    style={{
                        left: e.left,
                        width,
                        top: 6 + e.row * ROW + (ROW - FACE) / 2,
                        height: FACE,
                    }}
                >
                    {e.end ? (
                        <motion.span
                            // From open to answered: the bar settles into the line's colour.
                            initial={{ scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{
                                type: 'spring',
                                stiffness: 520,
                                damping: 30,
                            }}
                            className={cn(
                                'flex h-full items-center overflow-hidden rounded-full bg-(--line-bar) text-xs font-medium text-(--line-on) transition-[filter] group-hover:brightness-105',
                                width < 58
                                    ? 'justify-center'
                                    : 'justify-between gap-1 px-2.5',
                            )}
                        >
                            {width >= 58 && (
                                <span className="truncate">
                                    {width < 120 ? initials(e.name) : e.name}
                                </span>
                            )}
                            <Check
                                className="size-3.5 shrink-0"
                                strokeWidth={2.6}
                            />
                        </motion.span>
                    ) : (
                        <>
                            <span
                                className={cn(
                                    'absolute inset-y-0.5 right-2 left-0 flex items-center gap-2 overflow-hidden rounded-l-full pr-6 pl-3 text-xs font-medium whitespace-nowrap transition-colors duration-500',
                                    late
                                        ? 'bg-(--late-bar) text-destructive'
                                        : 'bg-(--wait-bar) text-(--line-saffron-ink)',
                                    width < 74 && 'pr-0 pl-0',
                                )}
                            >
                                {width > 170 && (
                                    <span className="truncate">{e.name}</span>
                                )}
                                {width >= 74 && (
                                    <span className="ml-auto tabular-nums">
                                        {ticking(waited)}
                                    </span>
                                )}
                            </span>
                            <motion.span
                                data-who
                                aria-hidden
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{
                                    type: 'spring',
                                    stiffness: 600,
                                    damping: 18,
                                }}
                                className={cn(
                                    'absolute top-0 right-0 grid place-items-center rounded-full bg-(--who-fill) text-[0.625rem] font-semibold text-white ring-2',
                                    late ? 'ring-destructive' : 'ring-card',
                                )}
                                style={
                                    {
                                        '--who': hue(e.name),
                                        width: FACE,
                                        height: FACE,
                                    } as React.CSSProperties
                                }
                            >
                                {initials(e.name)}
                            </motion.span>
                        </>
                    )}
                </Link>
            </TooltipTrigger>
            <TooltipContent>
                <span className="block font-medium">{e.name}</span>
                <span className="block opacity-80">
                    {t('Asked at :time', { time: clockTime(e.start) })}
                </span>
                <span className="block opacity-80">{summary}</span>
            </TooltipContent>
        </Tooltip>
    );
}
