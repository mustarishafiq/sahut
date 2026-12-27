import { Head, Link, usePage } from '@inertiajs/react';
import {
    ServerCog,
    ChevronRight,
    Plug,
    RadioTower,
    Tag,
    UsersRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { StaffAvatar } from '@/components/avatar';
import { Banner } from '@/components/customers/photo';
import { t, tn } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type Props = {
    lines: { total: number; off: number; unlinked: number };
    tokens: number;
    /** Owners and admins only. */
    shared: {
        people: number;
        invited: number;
        labels: number;
        rules: number;
        ai_key: boolean;
        ai_reply: boolean;
        alerts: boolean;
    } | null;
};

type Row = {
    title: string;
    href: string;
    icon: LucideIcon;
    /** One of the line colours. */
    color: string;
    /** How it stands now, so most visits end here. */
    now: string;
    /** Something to put right. */
    wrong?: boolean;
};

/** Every setting on one page, each with how it stands now. */
export default function Settings({ lines, tokens, shared }: Props) {
    const { auth, staffPhotos } = usePage().props;
    const { user } = auth;
    const rows: Row[] = [
        {
            title: t('Lines'),
            href: '/settings/lines',
            icon: RadioTower,
            color: 'cobalt',
            now:
                lines.off > 0
                    ? tn(
                          lines.off,
                          ':count line is disconnected',
                          ':count lines are disconnected',
                      )
                    : lines.unlinked > 0
                      ? tn(
                            lines.unlinked,
                            ':count is not linked yet',
                            ':count are not linked yet',
                        )
                      : lines.total > 0
                        ? tn(
                              lines.total,
                              ':count number or mailbox, working',
                              ':count numbers and mailboxes, all working',
                          )
                        : t('Link your first WhatsApp number or mailbox'),
            wrong: lines.off > 0,
        },
        ...(shared
            ? [
                  {
                      title: t('Team'),
                      href: '/settings/team',
                      icon: UsersRound,
                      color: 'rose',
                      now:
                          tn(shared.people, ':count person', ':count people') +
                          (shared.invited > 0
                              ? `, ${tn(shared.invited, ':count invited', ':count invited')}`
                              : ''),
                  },
                  {
                      title: t('Labels and tickets'),
                      href: '/settings/labels',
                      icon: Tag,
                      color: 'saffron',
                      now: `${tn(shared.labels, ':count label', ':count labels')}, ${tn(shared.rules, ':count rule that opens tickets by itself', ':count rules that open tickets by themselves')}`,
                  },
              ]
            : []),
        {
            title: t('Connections'),
            href: '/settings/connections',
            icon: Plug,
            color: 'plum',
            now: [
                shared &&
                    (shared.ai_key
                        ? shared.ai_reply
                            ? t('AI can read and reply')
                            : t('AI can only read')
                        : t('AI is not connected')),
                tokens > 0 &&
                    tn(
                        tokens,
                        ':count token of your own',
                        ':count tokens of your own',
                    ),
            ]
                .filter(Boolean)
                .join(', '),
        },
        ...(shared
            ? [
                  {
                      title: t('System'),
                      href: '/settings/system',
                      icon: ServerCog,
                      color: 'teal',
                      now: shared.alerts
                          ? t('You are told when a line disconnects')
                          : t('Nobody is told when a line disconnects'),
                      wrong: !shared.alerts,
                  },
              ]
            : []),
    ];

    return (
        <>
            <Head title={t('Settings')} />

            <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-8 md:py-8">
                <h1 className="text-2xl font-semibold tracking-tight">
                    {t('Settings')}
                </h1>

                <Link
                    href="/settings/account"
                    className="group mt-5 block overflow-hidden rounded-2xl border bg-card transition-colors hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                    <Banner
                        name={user.name}
                        photo={staffPhotos[user.id]}
                        className="h-20 sm:h-24"
                    />
                    <span className="flex items-center gap-4 px-4 pb-4 sm:px-5">
                        <StaffAvatar
                            person={user}
                            className="relative -mt-7 size-16 self-start text-2xl ring-4 ring-card min-[22.5rem]:size-20"
                        />
                        <span className="min-w-0 flex-1 pt-3">
                            <span className="block truncate text-lg leading-snug font-semibold tracking-tight">
                                {user.name}
                            </span>
                            <span className="block text-[0.9375rem] leading-snug text-muted-foreground">
                                {t('Picture, name, language')}
                            </span>
                        </span>
                        <Go />
                    </span>
                </Link>

                <ul className="mt-5 divide-y overflow-hidden rounded-2xl border bg-card">
                    {rows.map((row) => (
                        <li key={row.href}>
                            <Link
                                href={row.href}
                                prefetch
                                className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5"
                            >
                                <span
                                    data-line={row.color}
                                    className="grid size-12 shrink-0 place-items-center rounded-full bg-(--line-soft) text-(--line)"
                                >
                                    <row.icon
                                        className="size-5.5"
                                        strokeWidth={1.8}
                                    />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-base font-medium">
                                        {row.title}
                                    </span>
                                    <span
                                        className={cn(
                                            'block text-[0.9375rem] leading-snug text-muted-foreground',
                                            row.wrong && 'text-destructive',
                                        )}
                                    >
                                        {row.now}
                                    </span>
                                </span>
                                <Go />
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </>
    );
}

function Go() {
    return (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    );
}
