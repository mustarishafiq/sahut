import { useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Small, dependency-free charts for the Reports page. Bars are HTML (crisp at any width);
 * lines are SVG stretched over the same box, with strokes that do not scale.
 */

/** A round top for an axis: 0–4 → 4, 5–10 → 10, then 1, 2, 2.5 or 5 times a power of ten. */
export function niceMax(v: number): number {
    if (v <= 4) {
        return 4;
    }

    const p = 10 ** Math.floor(Math.log10(v));

    for (const m of [1, 2, 2.5, 5, 10]) {
        if (v <= m * p) {
            return m * p;
        }
    }

    return 10 * p;
}

export type Point = {
    label: string;
    /** Longer label for the tooltip. */
    title: string;
    bar: number;
    line: number | null;
};

/** Columns (the bar value) with a line over them, a light grid and a tooltip on hover. */
export function ColumnChart({
    points,
    barLabel,
    lineLabel,
    showLine,
    every = 1,
    height = 'h-56',
    highlight,
}: {
    points: Point[];
    barLabel: string;
    lineLabel?: string;
    showLine?: (v: number | null) => string;
    /** Show every n-th x label. */
    every?: number;
    height?: string;
    /** Index of a column to draw stronger. */
    highlight?: number;
}) {
    const [hover, setHover] = useState<number | null>(null);
    const hasLine = lineLabel !== undefined;
    const max = niceMax(
        Math.max(
            0,
            ...points.map((p) => p.bar),
            ...(hasLine ? points.map((p) => p.line ?? 0) : []),
        ),
    );
    const n = points.length;
    const x = (i: number) => ((i + 0.5) / n) * 100;
    const y = (v: number) => 100 - (v / max) * 100;
    const segments: string[] = [];

    if (hasLine) {
        let run: string[] = [];

        points.forEach((p, i) => {
            if (p.line === null) {
                if (run.length) {
                    segments.push(run.join(' '));
                }

                run = [];
            } else {
                run.push(`${x(i)},${y(p.line)}`);
            }
        });

        if (run.length) {
            segments.push(run.join(' '));
        }
    }

    const tip = hover !== null ? points[hover] : null;

    return (
        <div>
            <div className="flex gap-2">
                <div
                    className={cn(
                        'flex w-7 shrink-0 flex-col justify-between text-right text-2xs text-muted-foreground tabular-nums',
                        height,
                    )}
                    aria-hidden
                >
                    <span className="-translate-y-1/2">{max}</span>
                    <span>{max / 2}</span>
                    <span className="translate-y-1/2">0</span>
                </div>
                <div
                    className={cn('relative min-w-0 flex-1', height)}
                    onMouseLeave={() => setHover(null)}
                >
                    <div
                        className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                        aria-hidden
                    >
                        <span className="border-t border-dashed" />
                        <span className="border-t border-dashed" />
                        <span className="border-t" />
                    </div>
                    <div className="absolute inset-0 flex items-end">
                        {points.map((p, i) => (
                            <div
                                key={i}
                                className="flex h-full min-w-0 flex-1 items-end justify-center"
                                onMouseEnter={() => setHover(i)}
                            >
                                <div
                                    className={cn(
                                        'w-[68%] max-w-10 rounded-t-[3px] transition-colors',
                                        highlight === undefined ||
                                            highlight === i
                                            ? 'bg-primary/75'
                                            : 'bg-primary/30',
                                        hover === i && 'bg-primary',
                                    )}
                                    style={{
                                        height: `${(p.bar / max) * 100}%`,
                                        minHeight: p.bar ? 2 : 0,
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                    {hasLine && (
                        <svg
                            className="pointer-events-none absolute inset-0 size-full overflow-visible"
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            aria-hidden
                        >
                            {segments.map((pts, i) => (
                                <polyline
                                    key={i}
                                    points={pts}
                                    fill="none"
                                    className="stroke-foreground/70"
                                    strokeWidth={2}
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                />
                            ))}
                        </svg>
                    )}
                    {hasLine &&
                        points.map((p, i) =>
                            p.line === null ||
                            (p.line === 0 && hover !== i) ? null : (
                                <span
                                    key={i}
                                    aria-hidden
                                    className={cn(
                                        'pointer-events-none absolute size-1.5 -translate-1/2 rounded-full bg-foreground ring-2 ring-card transition-transform',
                                        hover === i && 'scale-150',
                                    )}
                                    style={{
                                        left: `${x(i)}%`,
                                        top: `${y(p.line)}%`,
                                    }}
                                />
                            ),
                        )}
                    {tip && hover !== null && (
                        <div
                            role="tooltip"
                            className="pointer-events-none absolute bottom-full z-10 mb-2 -translate-x-1/2 rounded-lg glass-tip px-2.5 py-1.5 text-2xs whitespace-nowrap"
                            style={{
                                left: `${Math.min(Math.max(x(hover), 12), 88)}%`,
                            }}
                        >
                            <div className="font-medium">{tip.title}</div>
                            <div className="tabular-nums">
                                {barLabel}: {tip.bar}
                            </div>
                            {hasLine && (
                                <div className="tabular-nums">
                                    {lineLabel}:{' '}
                                    {showLine
                                        ? showLine(tip.line)
                                        : (tip.line ?? '—')}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
            <div className="mt-1.5 ml-9 flex text-2xs text-muted-foreground tabular-nums">
                {points.map((p, i) => (
                    <span
                        key={i}
                        className="flex min-w-0 flex-1 justify-center whitespace-nowrap"
                    >
                        {i % every === 0 ? p.label : ''}
                    </span>
                ))}
            </div>
        </div>
    );
}

/** A line over time against a target (dashed), with dots and a tooltip. */
export function LineChart({
    points,
    target,
    show,
    every = 1,
    height = 'h-56',
}: {
    points: { label: string; title: string; value: number | null }[];
    target: number;
    show: (v: number | null) => string;
    every?: number;
    height?: string;
}) {
    const [hover, setHover] = useState<number | null>(null);
    const max = niceMax(
        Math.max(target * 1.5, ...points.map((p) => p.value ?? 0)),
    );
    const n = points.length;
    const x = (i: number) => ((i + 0.5) / n) * 100;
    const y = (v: number) => 100 - (Math.min(v, max) / max) * 100;
    const pts = points
        .map((p, i) => (p.value === null ? null : `${x(i)},${y(p.value)}`))
        .filter(Boolean)
        .join(' ');
    const tip = hover !== null ? points[hover] : null;

    return (
        <div>
            <div className="flex gap-2">
                <div
                    className={cn(
                        'flex w-7 shrink-0 flex-col justify-between text-right text-2xs text-muted-foreground tabular-nums',
                        height,
                    )}
                    aria-hidden
                >
                    <span className="-translate-y-1/2">{max}</span>
                    <span>{max / 2}</span>
                    <span className="translate-y-1/2">0</span>
                </div>
                <div
                    className={cn('relative min-w-0 flex-1', height)}
                    onMouseLeave={() => setHover(null)}
                >
                    <div
                        className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                        aria-hidden
                    >
                        <span className="border-t border-dashed" />
                        <span className="border-t border-dashed" />
                        <span className="border-t" />
                    </div>
                    <div
                        className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-(--ok)"
                        style={{ top: `${y(target)}%` }}
                    >
                        <span className="absolute right-0 bottom-0.5 text-2xs text-(--ok)">
                            Target {target} min
                        </span>
                    </div>
                    <svg
                        className="pointer-events-none absolute inset-0 size-full overflow-visible"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        aria-hidden
                    >
                        <polyline
                            points={pts}
                            fill="none"
                            className="stroke-primary"
                            strokeWidth={2}
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                        />
                    </svg>
                    {points.map((p, i) =>
                        p.value === null ? null : (
                            <span
                                key={i}
                                aria-hidden
                                className={cn(
                                    'pointer-events-none absolute size-2 -translate-1/2 rounded-full ring-2 ring-card transition-transform',
                                    p.value > target
                                        ? 'bg-destructive'
                                        : 'bg-primary',
                                    hover === i && 'scale-150',
                                )}
                                style={{
                                    left: `${x(i)}%`,
                                    top: `${y(p.value)}%`,
                                }}
                            />
                        ),
                    )}
                    <div className="absolute inset-0 flex">
                        {points.map((_, i) => (
                            <div
                                key={i}
                                className="h-full flex-1"
                                onMouseEnter={() => setHover(i)}
                            />
                        ))}
                    </div>
                    {tip && hover !== null && (
                        <div
                            role="tooltip"
                            className="pointer-events-none absolute bottom-full z-10 mb-2 -translate-x-1/2 rounded-lg glass-tip px-2.5 py-1.5 text-2xs whitespace-nowrap"
                            style={{
                                left: `${Math.min(Math.max(x(hover), 12), 88)}%`,
                            }}
                        >
                            <div className="font-medium">{tip.title}</div>
                            <div className="tabular-nums">
                                First reply: {show(tip.value)}
                            </div>
                        </div>
                    )}
                </div>
            </div>
            <div className="mt-1.5 ml-9 flex text-2xs text-muted-foreground tabular-nums">
                {points.map((p, i) => (
                    <span
                        key={i}
                        className="flex min-w-0 flex-1 justify-center whitespace-nowrap"
                    >
                        {i % every === 0 ? p.label : ''}
                    </span>
                ))}
            </div>
        </div>
    );
}

/** One labelled horizontal bar; the caller sets its colour through className. */
export function BarRow({
    label,
    value,
    max,
    note,
    barClassName,
    line,
    children,
}: {
    /** A line's colour, for bg-(--line) in barClassName. */
    line?: string;
    label: React.ReactNode;
    value: number;
    max: number;
    note?: React.ReactNode;
    barClassName?: string;
    children?: React.ReactNode;
}) {
    return (
        <li
            data-line={line}
            className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm"
        >
            <span className="flex min-w-0 items-center gap-2 truncate">
                {children}
                <span className="truncate">{label}</span>
            </span>
            <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                <span
                    className={cn(
                        'block h-full rounded-full',
                        barClassName ?? 'bg-primary',
                    )}
                    style={{
                        width: `${max ? (value / max) * 100 : 0}%`,
                        minWidth: value ? 4 : 0,
                    }}
                />
            </span>
            <span className="min-w-8 text-right tabular-nums">
                {value}
                {note}
            </span>
        </li>
    );
}

/** A tiny trend line for a figure tile. */
export function Spark({
    values,
    className,
}: {
    values: (number | null)[];
    className?: string;
}) {
    const v = values.map((x) => x ?? 0);
    const max = Math.max(1, ...v);

    if (v.length < 2) {
        return null;
    }

    const pts = v
        .map((x, i) => `${(i / (v.length - 1)) * 100},${30 - (x / max) * 28}`)
        .join(' ');

    return (
        <svg
            viewBox="0 0 100 32"
            preserveAspectRatio="none"
            className={cn('h-8 w-full overflow-visible', className)}
            aria-hidden
        >
            <polyline
                points={`0,32 ${pts} 100,32`}
                className="fill-current opacity-10"
                stroke="none"
            />
            <polyline
                points={pts}
                fill="none"
                className="stroke-current"
                strokeWidth={1.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
            />
        </svg>
    );
}

/** Parts of a whole as one rounded bar, with a legend. */
export function StackBar({
    parts,
}: {
    parts: {
        key: string;
        label: React.ReactNode;
        value: number;
        className: string;
    }[];
}) {
    const total = parts.reduce((s, p) => s + p.value, 0);

    return (
        <div>
            <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted">
                {total > 0 &&
                    parts
                        .filter((p) => p.value > 0)
                        .map((p) => (
                            <span
                                key={p.key}
                                className={cn('h-full', p.className)}
                                style={{ width: `${(p.value / total) * 100}%` }}
                            />
                        ))}
            </div>
            <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                {parts.map((p) => (
                    <li
                        key={p.key}
                        className="inline-flex items-center gap-1.5"
                    >
                        <span
                            className={cn('size-2 rounded-full', p.className)}
                        />
                        {p.label}
                        <span className="text-foreground tabular-nums">
                            {p.value}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
