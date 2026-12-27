import { Head, Link, router, usePage, usePoll } from '@inertiajs/react';
import { ChevronRight, Inbox, WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Avatar, CustomerAvatar, StaffAvatar } from '@/components/avatar';
import { PriorityBadge } from '@/components/chat/ticket';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { duration, listTime, minutesSince, minutesText } from '@/lib/chat';
import { t, tn } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Device, Person, TicketChip } from '@/types/chat';

type Waiting = {
    id: number;
    device_id: number;
    name: string;
    photo: string | null;
    is_group: boolean;
    preview: string | null;
    unread: number;
    /** Their first message we have not answered. */
    since: string;
    assignee: Person | null;
    ticket: TicketChip | null;
};

type Props = {
    waiting: Waiting[];
    counts: { waiting: number; mine: number; unassigned: number };
    target: number;
    today: {
        received: number;
        sent: number;
        new_chats: number;
        first_reply: number | null;
        within_target: number | null;
    };
    tickets: {
        total: number;
        items: (TicketChip & {
            subject: string;
            conversation_id: number;
            name: string;
            photo: string | null;
            is_group: boolean;
        })[];
    };
    mentions: {
        id: number;
        body: string;
        at: string;
        author: Person | null;
        conversation_id: number;
        name: string;
    }[];
    team: (Person & { open: number; waiting: number })[];
    devices: Pick<Device, 'id' | 'name' | 'color' | 'channel'>[];
};

/** How many show before "Show all": the longest waits, and the rest of the page stays near. */
const FIRST = 8;

type View = 'waiting' | 'mine' | 'unassigned';

const LIVE = [
    'waiting',
    'counts',
    'today',
    'tickets',
    'mentions',
    'team',
    'unreadTotal',
    'linesDown',
    'menuLines',
];

function greeting(name: string): string {
    const hour = new Date().getHours();
    const first = { name: name.split(' ')[0] };

    if (hour < 12) {
        return t('Good morning, :name', first);
    }

    // In Malay the afternoon splits at two (tengah hari, petang).
    if (hour < 14) {
        return t('Good day, :name', first);
    }

    return hour < 19
        ? t('Good afternoon, :name', first)
        : t('Good evening, :name', first);
}

/** What needs doing now: who has waited longest, and what is on your own plate. */
export default function Today(props: Props) {
    const { waiting, counts, target, today, tickets, mentions, team } = props;
    const { auth, demo, linesDown } = usePage().props;
    const [view, setView] = useState<View>('waiting');
    const [all, setAll] = useState(false);
    usePoll(15000, { only: LIVE });

    const devices = new Map(props.devices.map((d) => [d.id, d]));
    const shown = waiting.filter(
        (w) =>
            view === 'waiting' ||
            (view === 'mine'
                ? w.assignee?.id === auth.user.id
                : w.assignee === null),
    );
    const longest = waiting[0];
    const yours = mentions.length + tickets.total;
    return (
        <>
            <Head title={t('Today')} />

            <div className="mx-auto w-full max-w-[84rem] px-4 pt-5 pb-10 md:px-8 md:pt-8">
                <header>
                    <p className="text-[0.9375rem] text-muted-foreground">
                        {greeting(auth.user.name)}
                    </p>
                    <h1 className="mt-1 text-[1.625rem] leading-tight font-semibold tracking-tight text-balance md:text-[2rem]">
                        {counts.waiting > 0
                            ? tn(
                                  counts.waiting,
                                  ':count customer is waiting for an answer',
                                  ':count customers are waiting for an answer',
                              )
                            : t('Nobody is waiting for an answer')}
                    </h1>
                    {longest && (
                        <p className="mt-2 text-[0.9375rem] text-muted-foreground">
                            {t('The longest is :name, for :time.', {
                                name: longest.name,
                                time: minutesText(minutesSince(longest.since)),
                            })}
                        </p>
                    )}
                </header>

                {demo && (
                    <p className="mt-5 rounded-2xl bg-bubble-out px-4 py-3.5 text-[0.9375rem] leading-relaxed">
                        <strong className="font-semibold">
                            {t('This is a demo.')}
                        </strong>{' '}
                        {t(
                            'The customers are made up and nothing is sent. Answer one of them: they write back.',
                        )}
                    </p>
                )}

                <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
                    <section
                        aria-label={t('Waiting for an answer')}
                        className="overflow-hidden rounded-2xl border bg-card"
                    >
                        {counts.waiting > 0 && (
                            <div className="border-b p-3 sm:px-4">
                                <Segmented
                                    id="today-view"
                                    label={t('Who is waiting')}
                                    large
                                    className="sm:w-fit sm:[&>button]:px-3"
                                    value={view}
                                    options={[
                                        {
                                            key: 'waiting',
                                            label: t('Everyone'),
                                            count: counts.waiting,
                                        },
                                        {
                                            key: 'mine',
                                            label: t('Mine'),
                                            count: counts.mine,
                                        },
                                        {
                                            key: 'unassigned',
                                            label: t('Not taken'),
                                            count: counts.unassigned,
                                        },
                                    ]}
                                    onChange={setView}
                                />
                            </div>
                        )}

                        {shown.length > 0 ? (
                            <ul className="divide-y">
                                <AnimatePresence initial={false}>
                                    {(all ? shown : shown.slice(0, FIRST)).map(
                                        (w) => (
                                            <motion.li
                                                key={w.id}
                                                layout="position"
                                                exit={{ opacity: 0, height: 0 }}
                                            >
                                                <WaitingRow
                                                    chat={w}
                                                    target={target}
                                                    device={
                                                        devices.size > 1
                                                            ? devices.get(
                                                                  w.device_id,
                                                              )
                                                            : undefined
                                                    }
                                                    me={auth.user.id}
                                                />
                                            </motion.li>
                                        ),
                                    )}
                                </AnimatePresence>
                            </ul>
                        ) : (
                            <Nobody
                                none={props.devices.length === 0}
                                manager={auth.manager}
                                all={counts.waiting === 0}
                            />
                        )}
                        {!all && shown.length > FIRST && (
                            <button
                                type="button"
                                onClick={() => setAll(true)}
                                className="h-12 w-full border-t text-[0.9375rem] font-medium text-primary transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                            >
                                {t('Show all :count', { count: shown.length })}
                            </button>
                        )}
                        {all && counts.waiting > waiting.length && (
                            <Link
                                href="/inbox"
                                className="block border-t px-5 py-3 text-center text-sm font-medium text-muted-foreground hover:text-foreground"
                            >
                                {t('See everyone in the Inbox')}
                            </Link>
                        )}
                    </section>

                    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-1">
                        {linesDown.length > 0 && (
                            <Link
                                href="/settings/lines"
                                className="group flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/[0.06] p-4 transition-colors hover:bg-destructive/[0.09] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-lg:order-first md:col-span-2 lg:col-span-1"
                            >
                                <WifiOff className="mt-0.5 size-5 shrink-0 text-destructive" />
                                <span className="min-w-0 flex-1">
                                    <span className="block font-medium">
                                        {linesDown.length === 1
                                            ? t(':name is disconnected', {
                                                  name: linesDown[0].name,
                                              })
                                            : t(
                                                  ':count lines are disconnected',
                                                  { count: linesDown.length },
                                              )}
                                    </span>
                                    <span className="mt-0.5 block text-sm text-muted-foreground">
                                        {t(
                                            'New messages there do not come in.',
                                        )}
                                    </span>
                                </span>
                                <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                            </Link>
                        )}

                        <Card
                            title={t('For you')}
                            more={
                                tickets.total > tickets.items.length
                                    ? {
                                          href: '/tickets?mine=1',
                                          label: t('All :count tickets', {
                                              count: tickets.total,
                                          }),
                                      }
                                    : undefined
                            }
                        >
                            {yours === 0 ? (
                                <p className="px-5 pb-5 text-[0.9375rem] text-muted-foreground">
                                    {t(
                                        'No tickets of yours, and no notes that mention you.',
                                    )}
                                </p>
                            ) : (
                                <ul className="px-2 pb-2">
                                    {mentions.map((m) => (
                                        <li key={`m${m.id}`}>
                                            <Link
                                                href={`/inbox/${m.conversation_id}`}
                                                className="flex gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                            >
                                                <StaffAvatar
                                                    person={
                                                        m.author ?? {
                                                            id: 0,
                                                            name: t('Someone'),
                                                        }
                                                    }
                                                    className="size-10 text-sm"
                                                />
                                                <span className="min-w-0 flex-1 text-[0.9375rem]">
                                                    <span className="line-clamp-2">
                                                        {m.body}
                                                    </span>
                                                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                                                        {t(
                                                            ':author about :name',
                                                            {
                                                                author:
                                                                    m.author
                                                                        ?.name ??
                                                                    t(
                                                                        'Someone',
                                                                    ),
                                                                name: m.name,
                                                            },
                                                        )}
                                                        , {listTime(m.at)}
                                                    </span>
                                                </span>
                                            </Link>
                                        </li>
                                    ))}
                                    {tickets.items.map((ticket) => (
                                        <li key={`t${ticket.id}`}>
                                            <Link
                                                href={`/inbox/${ticket.conversation_id}`}
                                                className="flex gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                            >
                                                <Avatar
                                                    name={ticket.name}
                                                    photo={ticket.photo}
                                                    group={ticket.is_group}
                                                    className="size-10 text-sm"
                                                />
                                                <span className="min-w-0 flex-1 text-[0.9375rem]">
                                                    <span className="line-clamp-2 font-medium">
                                                        {ticket.subject}
                                                    </span>
                                                    <span className="mt-0.5 flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                                                        <span className="truncate">
                                                            {ticket.name}
                                                        </span>
                                                        {[
                                                            'urgent',
                                                            'high',
                                                        ].includes(
                                                            ticket.priority,
                                                        ) && (
                                                            <PriorityBadge
                                                                priority={
                                                                    ticket.priority
                                                                }
                                                                className="shrink-0"
                                                            />
                                                        )}
                                                    </span>
                                                </span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>

                        <Card
                            title={t('So far today')}
                            more={{
                                href: '/reports?period=today',
                                label: t('Report'),
                            }}
                        >
                            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 px-5 pb-5">
                                <Fact
                                    label={t('Half were answered within')}
                                    value={minutesText(today.first_reply)}
                                />
                                <Fact
                                    label={t('Answered in :count min', {
                                        count: target,
                                    })}
                                    value={
                                        today.within_target === null
                                            ? '–'
                                            : `${today.within_target}%`
                                    }
                                />
                                <Fact
                                    label={t('Messages in')}
                                    value={String(today.received)}
                                />
                                <Fact
                                    label={t('New customers')}
                                    value={String(today.new_chats)}
                                />
                            </dl>
                        </Card>

                        {team.length > 1 && (
                            <Card
                                title={t('Who has how much')}
                                className="md:max-lg:col-span-2"
                            >
                                <ul className="space-y-3.5 px-5 pb-5">
                                    {team.map((p) => (
                                        <li
                                            key={p.id}
                                            className="flex items-center gap-3"
                                        >
                                            <StaffAvatar
                                                person={p}
                                                className="size-10 text-sm"
                                            />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-[0.9375rem] leading-snug">
                                                    {p.name}
                                                </span>
                                                <span className="block text-sm text-muted-foreground tabular-nums">
                                                    {t(':open open', {
                                                        open: p.open,
                                                    })}
                                                </span>
                                            </span>
                                            {p.waiting > 0 && (
                                                <span className="shrink-0 text-sm font-medium tabular-nums">
                                                    {t(':count waiting', {
                                                        count: p.waiting,
                                                    })}
                                                </span>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}

/** One person waiting: who, what they said, how long, and who has it. */
function WaitingRow({
    chat,
    target,
    device,
    me,
}: {
    chat: Waiting;
    target: number;
    device?: Pick<Device, 'name' | 'color'>;
    me: number;
}) {
    const [taking, setTaking] = useState(false);
    const late = minutesSince(chat.since) > target;

    return (
        <div className="relative flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-foreground/[0.025] sm:px-5">
            <CustomerAvatar
                name={chat.name}
                photo={chat.photo}
                group={chat.is_group}
                line={device?.color}
            />
            <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2.5">
                    <Link
                        href={`/inbox/${chat.id}`}
                        className="truncate text-base leading-snug font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    >
                        {chat.name}
                    </Link>
                    {device && (
                        <span className="shrink-0 text-sm text-muted-foreground max-sm:hidden">
                            {device.name}
                        </span>
                    )}
                </p>
                <p className="truncate text-[0.9375rem] text-muted-foreground">
                    {chat.preview}
                </p>
                <p
                    className={cn(
                        'truncate text-sm font-medium',
                        late ? 'text-destructive' : 'text-muted-foreground',
                    )}
                >
                    {t('Waiting for :time', { time: duration(chat.since) })}
                </p>
            </div>
            {chat.assignee ? (
                <span
                    title={t('Assigned to :name', {
                        name: chat.assignee.name,
                    })}
                    className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground"
                >
                    <span className="hidden xl:inline">
                        {chat.assignee.id === me
                            ? t('You')
                            : chat.assignee.name.split(' ')[0]}
                    </span>
                    <StaffAvatar person={chat.assignee} className="size-8" />
                </span>
            ) : (
                <Button
                    variant="outline"
                    className="relative z-10 h-10 shrink-0 px-3 text-[0.9375rem] min-[22.5rem]:px-4"
                    disabled={taking}
                    onClick={() =>
                        router.patch(
                            `/conversations/${chat.id}`,
                            { assigned_user_id: me },
                            {
                                only: LIVE,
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
        </div>
    );
}

function Nobody({
    none,
    manager,
    all,
}: {
    /** No line yet, so nobody could write. */
    none: boolean;
    manager: boolean;
    all: boolean;
}) {
    return (
        <div className="grid place-items-center px-6 py-16 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
                <Inbox className="size-6" strokeWidth={1.8} />
            </span>
            <h2 className="mt-4 text-lg font-semibold">
                {none
                    ? t('Start with a line')
                    : all
                      ? t('All answered')
                      : t('Nobody here')}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {none
                    ? t(
                          'Link a WhatsApp number or a mailbox, and customers who write to it show up here.',
                      )
                    : all
                      ? t(
                            'When a customer writes, they show up here with how long they have waited.',
                        )
                      : t('Look under Everyone for the others.')}
            </p>
            {none ? (
                manager && (
                    <Button asChild className="mt-5">
                        <Link href="/settings/lines">{t('Add a line')}</Link>
                    </Button>
                )
            ) : (
                <Button asChild variant="outline" className="mt-5">
                    <Link href="/inbox">{t('Open the Inbox')}</Link>
                </Button>
            )}
        </div>
    );
}

function Card({
    title,
    more,
    className,
    children,
}: {
    title: string;
    className?: string;
    more?: { href: string; label: string };
    children: React.ReactNode;
}) {
    return (
        <section
            className={cn('min-w-0 rounded-2xl border bg-card', className)}
        >
            <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
                <h2 className="font-semibold">{title}</h2>
                {more && (
                    <Link
                        href={more.href}
                        className="rounded text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        {more.label}
                    </Link>
                )}
            </div>
            {children}
        </section>
    );
}

function Fact({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex flex-col-reverse justify-end">
            <dt className="mt-0.5 text-sm leading-snug text-muted-foreground">
                {label}
            </dt>
            <dd className="text-2xl font-semibold tracking-tight tabular-nums">
                {value}
            </dd>
        </div>
    );
}
