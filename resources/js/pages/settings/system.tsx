import { Head, router } from '@inertiajs/react';
import {
    CircleCheck,
    CircleDashed,
    CircleX,
    RefreshCw,
    TriangleAlert,
} from 'lucide-react';
import { Fragment, useState } from 'react';
import Heading from '@/components/heading';
import { Button } from '@/components/ui/button';
import { clockTime } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { SystemCheckGroup, SystemCheckItem } from '@/types/chat';

const look = {
    fail: { icon: CircleX, className: 'text-destructive' },
    warn: { icon: TriangleAlert, className: 'text-lamp' },
    off: { icon: CircleDashed, className: 'text-muted-foreground' },
    ok: { icon: CircleCheck, className: 'text-ok' },
} as const;

/** What the server still needs: each check says what is wrong and how to fix it. */
export default function SystemCheck({
    groups,
    checked_at,
}: {
    groups: SystemCheckGroup[];
    checked_at: string;
}) {
    const [checking, setChecking] = useState(false);
    const items = groups.flatMap((g) => g.items);
    const fail = items.filter((i) => i.status === 'fail').length;
    const warn = items.filter((i) => i.status === 'warn').length;

    return (
        <>
            <Head title="System check" />
            <h1 className="sr-only">System check</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="System check"
                    description="What this server still needs for Sahut to work. Fix the red ones first."
                />

                <div
                    className={cn(
                        'flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-5 py-4',
                        fail > 0 && 'border-destructive/40',
                    )}
                >
                    {fail > 0 ? (
                        <CircleX className="size-5 shrink-0 text-destructive" />
                    ) : warn > 0 ? (
                        <TriangleAlert className="size-5 shrink-0 text-lamp" />
                    ) : (
                        <CircleCheck className="size-5 shrink-0 text-ok" />
                    )}
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">
                            {fail === 0 && warn === 0
                                ? 'Everything is set up.'
                                : [
                                      fail > 0 &&
                                          `${fail} ${fail === 1 ? 'thing needs' : 'things need'} fixing`,
                                      warn > 0 && `${warn} to look at`,
                                  ]
                                      .filter(Boolean)
                                      .join(', ') + '.'}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                            Checked at {clockTime(checked_at)}
                        </p>
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={checking}
                        onClick={() =>
                            router.reload({
                                onStart: () => setChecking(true),
                                onFinish: () => setChecking(false),
                            })
                        }
                    >
                        <RefreshCw className={cn(checking && 'animate-spin')} />
                        {checking ? 'Checking…' : 'Check again'}
                    </Button>
                </div>

                {groups.map((group) => (
                    <section
                        key={group.title}
                        className="rounded-2xl border bg-card"
                    >
                        <h3 className="border-b px-5 py-3.5 text-sm font-semibold">
                            {group.title}
                        </h3>
                        <ul className="divide-y">
                            {group.items.map((item) => (
                                <Row key={item.label} item={item} />
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
        </>
    );
}

function Row({ item }: { item: SystemCheckItem }) {
    const { icon: Icon, className } = look[item.status];

    return (
        <li className="flex gap-3 px-5 py-3.5">
            <Icon className={cn('mt-0.5 size-4 shrink-0', className)} />
            <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{item.label}</p>
                <p className="mt-0.5 text-xs break-words text-muted-foreground">
                    {item.detail}
                </p>
                {item.fix && (
                    <p className="mt-2 rounded-lg bg-foreground/[0.04] px-3 py-2 text-xs leading-relaxed break-words">
                        <span className="font-medium">Fix: </span>
                        <Code text={item.fix} />
                    </p>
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
                        className="rounded bg-muted px-1 py-0.5 font-mono text-[0.6875rem] select-all"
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
