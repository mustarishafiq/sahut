import { router } from '@inertiajs/react';
import {
    ChevronDown,
    CircleCheck,
    CircleDashed,
    CircleX,
    RefreshCw,
    TriangleAlert,
} from 'lucide-react';
import { Fragment, useState } from 'react';
import { Button } from '@/components/ui/button';
import { clockTime } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { SystemCheckGroup, SystemCheckItem } from '@/types/chat';
import { t, tn } from '@/lib/i18n';

const look = {
    fail: { icon: CircleX, className: 'text-destructive' },
    warn: { icon: TriangleAlert, className: 'text-lamp' },
    off: { icon: CircleDashed, className: 'text-muted-foreground' },
    ok: { icon: CircleCheck, className: 'text-ok' },
} as const;

/** What the server still needs: what is broken in full, the rest folded away until asked for. */
export function SystemCheck({
    groups,
    checked_at,
}: {
    groups: SystemCheckGroup[];
    checked_at: string;
}) {
    const [checking, setChecking] = useState(false);
    const items = groups.flatMap((g) => g.items);
    const fail = items.filter((i) => i.status === 'fail');
    const warn = items.filter((i) => i.status === 'warn');
    const fine = items.filter((i) => i.status === 'ok' || i.status === 'off');
    const worst = fail.length ? 'fail' : warn.length ? 'warn' : 'ok';
    const { icon: Icon, className } = look[worst];

    return (
        <section className="overflow-hidden rounded-2xl border bg-card">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-4 sm:px-5">
                <Icon className={cn('size-7 shrink-0', className)} />
                <div className="min-w-0 flex-[1_1_11rem]">
                    <h2 className="text-lg leading-snug font-semibold">
                        {fail.length > 0
                            ? tn(
                                  fail.length,
                                  ':count thing needs fixing',
                                  ':count things need fixing',
                              )
                            : warn.length > 0
                              ? t('Sahut works')
                              : t('Everything is set up.')}
                    </h2>
                    <p className="text-sm text-muted-foreground tabular-nums">
                        {t('Checked at :time', {
                            time: clockTime(checked_at),
                        })}
                    </p>
                </div>
                <Button
                    variant="outline"
                    className="h-10 max-sm:w-full lg:h-9"
                    disabled={checking}
                    onClick={() =>
                        router.reload({
                            only: ['check'],
                            onStart: () => setChecking(true),
                            onFinish: () => setChecking(false),
                        })
                    }
                >
                    <RefreshCw className={cn(checking && 'animate-spin')} />
                    {checking ? t('Checking…') : t('Check again')}
                </Button>
            </div>

            <Items items={fail} />
            {warn.length > 0 && (
                <Fold
                    status="warn"
                    title={tn(
                        warn.length,
                        ':count thing to look at',
                        ':count things to look at',
                    )}
                >
                    <Items items={warn} />
                </Fold>
            )}
            {fine.length > 0 && (
                <Fold
                    status="ok"
                    title={tn(
                        fine.length,
                        ':count thing is fine',
                        ':count things are fine',
                    )}
                >
                    <Items items={fine} />
                </Fold>
            )}
        </section>
    );
}

function Fold({
    status,
    title,
    children,
}: {
    status: 'warn' | 'ok';
    title: string;
    children: React.ReactNode;
}) {
    const { icon: Icon, className } = look[status];

    return (
        <details className="group/fold border-t">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 text-base font-medium transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5 [&::-webkit-details-marker]:hidden">
                <Icon className={cn('size-5 shrink-0', className)} />
                <span className="flex-1">{title}</span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open/fold:rotate-180" />
            </summary>
            {children}
        </details>
    );
}

function Items({ items }: { items: SystemCheckItem[] }) {
    return (
        <ul>
            {items.map((item) => (
                <Row key={item.label} item={item} />
            ))}
        </ul>
    );
}

function Row({ item }: { item: SystemCheckItem }) {
    const { icon: Icon, className } = look[item.status];

    return (
        <li className="flex gap-3 border-t px-4 py-3.5 sm:px-5">
            <Icon className={cn('mt-0.5 size-5 shrink-0', className)} />
            <div className="min-w-0 flex-1">
                <p className="text-base leading-snug font-medium break-words">
                    {item.label}
                </p>
                <p className="mt-0.5 text-[0.9375rem] break-words text-muted-foreground">
                    {item.detail}
                </p>
                {item.fix && (
                    <details className="group/fix">
                        <summary className="-mb-2 inline-flex min-h-10 cursor-pointer list-none items-center gap-1 rounded text-[0.9375rem] font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                            {t('How to fix it')}
                            <ChevronDown className="size-4 transition-transform group-open/fix:rotate-180" />
                        </summary>
                        <p className="mt-2 rounded-xl bg-foreground/[0.04] px-3.5 py-3 text-[0.9375rem] leading-relaxed break-words">
                            <Code text={item.fix} />
                        </p>
                    </details>
                )}
            </div>
        </li>
    );
}

/** `backticks` in a fix become code, so commands and settings can be copied as written. */
function Code({ text }: { text: string }) {
    return (
        <>
            {text.split('`').map((part, i) =>
                i % 2 === 1 ? (
                    <code
                        key={i}
                        className="rounded bg-muted px-1 py-0.5 font-mono text-[0.8125rem] select-all"
                    >
                        {part}
                    </code>
                ) : (
                    <Fragment key={i}>{part}</Fragment>
                ),
            )}
        </>
    );
}
