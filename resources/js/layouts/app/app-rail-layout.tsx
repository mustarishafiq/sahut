import { Link, usePage } from '@inertiajs/react';
import { ChartLine, Inbox, RadioTower, Settings, Ticket } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { LineDot } from '@/components/chat/line';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { UserMenuContent } from '@/components/user-menu-content';
import { hue, initials } from '@/lib/chat';
import { cn } from '@/lib/utils';

type Item = { title: string; href: string; icon: LucideIcon; match: string };

const items: Item[] = [
    { title: 'Inbox', href: '/inbox', icon: Inbox, match: '/inbox' },
    { title: 'Tickets', href: '/tickets', icon: Ticket, match: '/tickets' },
    { title: 'Lines', href: '/lines', icon: RadioTower, match: '/lines' },
    { title: 'Reports', href: '/reports', icon: ChartLine, match: '/reports' },
    {
        title: 'Settings',
        href: '/settings/profile',
        icon: Settings,
        match: '/settings',
    },
];

/** A red light on Lines while any linked line is off. */
function DownDot({ count, className }: { count: number; className?: string }) {
    return (
        <AnimatePresence>
            {count > 0 && (
                <motion.span
                    role="img"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className={cn(
                        'size-2.5 shrink-0 rounded-full bg-destructive ring-2 ring-sidebar',
                        className,
                    )}
                    aria-label={`${count} ${count === 1 ? 'line' : 'lines'} disconnected`}
                />
            )}
        </AnimatePresence>
    );
}

function Badge({ count, className }: { count: number; className?: string }) {
    if (count < 1) {
        return null;
    }

    return (
        <motion.span
            key={count}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 700, damping: 22 }}
            className={cn(
                'min-w-4.5 rounded-full bg-primary px-1 text-center text-[0.6875rem] leading-4.5 font-semibold text-primary-foreground tabular-nums',
                className,
            )}
        >
            {count > 99 ? '99+' : count}
        </motion.span>
    );
}

/**
 * The menu beside the work. Computers: names, and every line with its open chats.
 * Tablets: icons only. Phones: a bar at the bottom, out of the way while a chat or ticket is open.
 */
export default function AppRailLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const { url, props, component } = usePage();
    const user = props.auth.user;
    const unread = props.unreadTotal ?? 0;
    const down = props.linesDown ?? [];
    const lines = props.menuLines ?? [];
    const active = (item: Item) => url.startsWith(item.match);
    const [path, search] = url.split('?');
    const onLine = path.startsWith('/inbox')
        ? Number(new URLSearchParams(search).get('line'))
        : 0;
    const reading =
        /^\/inbox\/\d+/.test(path) ||
        (path === '/tickets' && new URLSearchParams(search).has('ticket'));

    return (
        <div className="flex h-dvh overflow-hidden bg-background">
            <nav
                aria-label="Main"
                className="hidden w-16 shrink-0 flex-col bg-sidebar px-2.5 pt-4 pb-3 md:flex lg:w-54 lg:px-3"
            >
                <Link
                    href="/inbox"
                    aria-label="Sahut"
                    className="mb-4 flex items-center justify-center gap-2.5 rounded-lg py-1 text-lg font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:justify-start lg:px-2.5"
                >
                    <AppLogoIcon className="size-7 shrink-0" />
                    <span className="hidden lg:inline">Sahut</span>
                </Link>

                <ul className="flex flex-col gap-0.5">
                    {items.map((item) => (
                        <li key={item.title}>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Link
                                        href={item.href}
                                        prefetch
                                        aria-current={
                                            active(item) ? 'page' : undefined
                                        }
                                        className={cn(
                                            'relative isolate flex h-11 items-center justify-center gap-3 rounded-[0.625rem] text-[0.9375rem] font-medium text-foreground/75 transition-colors hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:h-10 lg:justify-start lg:px-3',
                                            active(item) &&
                                                'font-semibold text-foreground',
                                        )}
                                    >
                                        <item.icon
                                            className="size-5 shrink-0 lg:size-[1.15rem]"
                                            strokeWidth={1.8}
                                        />
                                        <span className="sr-only flex-1 lg:not-sr-only">
                                            {item.title}
                                        </span>
                                        {active(item) && (
                                            <motion.span
                                                layoutId="rail-active"
                                                transition={{
                                                    type: 'spring',
                                                    stiffness: 520,
                                                    damping: 38,
                                                }}
                                                className="absolute inset-0 -z-10 rounded-[0.625rem] bg-sidebar-accent"
                                            />
                                        )}
                                        {item.match === '/inbox' && (
                                            <Badge
                                                count={unread}
                                                className="max-lg:absolute max-lg:top-1 max-lg:right-1"
                                            />
                                        )}
                                        {item.match === '/lines' && (
                                            <DownDot
                                                count={down.length}
                                                className="max-lg:absolute max-lg:top-2 max-lg:right-2"
                                            />
                                        )}
                                    </Link>
                                </TooltipTrigger>
                                <TooltipContent
                                    side="right"
                                    className="lg:hidden"
                                >
                                    {item.title}
                                </TooltipContent>
                            </Tooltip>
                        </li>
                    ))}
                </ul>

                <div className="mt-6 hidden min-h-0 flex-1 flex-col lg:flex">
                    {lines.length > 0 && (
                        <>
                            <h2 className="px-3 pb-1.5 text-xs text-muted-foreground">
                                Lines
                            </h2>
                            <ul className="min-h-0 overflow-y-auto">
                                {lines.map((line) => {
                                    const off = down.some(
                                        (d) => d.id === line.id,
                                    );

                                    return (
                                        <li key={line.id}>
                                            <Link
                                                href={
                                                    onLine === line.id
                                                        ? '/inbox'
                                                        : `/inbox?line=${line.id}`
                                                }
                                                aria-current={
                                                    onLine === line.id
                                                        ? 'true'
                                                        : undefined
                                                }
                                                title={
                                                    off
                                                        ? `${line.name} is disconnected`
                                                        : undefined
                                                }
                                                className={cn(
                                                    'flex h-9 items-center gap-3 rounded-[0.625rem] px-3.5 text-sm text-foreground/75 transition-colors hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
                                                    onLine === line.id &&
                                                        'bg-sidebar-accent font-medium text-foreground',
                                                )}
                                            >
                                                <LineDot color={line.color} />
                                                <span className="min-w-0 flex-1 truncate">
                                                    {line.name}
                                                </span>
                                                {off ? (
                                                    <span className="text-xs text-destructive">
                                                        Off
                                                    </span>
                                                ) : (
                                                    line.open_count > 0 && (
                                                        <span className="text-xs text-muted-foreground tabular-nums">
                                                            {line.open_count}
                                                        </span>
                                                    )
                                                )}
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </>
                    )}
                </div>

                {user && (
                    <DropdownMenu>
                        <DropdownMenuTrigger
                            className="mt-auto flex items-center justify-center gap-2.5 rounded-[0.625rem] py-1.5 text-left text-sm font-medium transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:justify-start lg:px-2"
                            aria-label={`Account of ${user.name}`}
                        >
                            <span
                                data-who
                                style={
                                    {
                                        '--who': hue(user.name),
                                    } as React.CSSProperties
                                }
                                className="grid size-8 shrink-0 place-items-center rounded-full bg-(--who-soft) text-xs font-semibold text-(--who-ink)"
                            >
                                {initials(user.name)}
                            </span>
                            <span className="hidden min-w-0 truncate lg:block">
                                {user.name}
                            </span>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            side="top"
                            align="start"
                            className="min-w-60"
                        >
                            <UserMenuContent user={user} />
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </nav>

            <main
                className={cn(
                    'flex min-w-0 flex-1 flex-col overflow-y-auto md:pb-0',
                    !reading && 'pb-[calc(4rem+env(safe-area-inset-bottom))]',
                )}
            >
                <motion.div
                    key={component}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.18 }}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    {children}
                </motion.div>
            </main>

            {!reading && (
                <nav
                    aria-label="Main"
                    className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch border-t glass-bar pb-[env(safe-area-inset-bottom)] md:hidden"
                >
                    {items.map((item) => (
                        <Link
                            key={item.title}
                            href={item.href}
                            aria-current={active(item) ? 'page' : undefined}
                            className={cn(
                                'flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
                                active(item) && 'font-semibold text-primary',
                            )}
                        >
                            <span className="relative">
                                <item.icon
                                    className="size-[1.375rem]"
                                    strokeWidth={1.8}
                                />
                                {item.match === '/inbox' && (
                                    <Badge
                                        count={unread}
                                        className="absolute -top-1.5 left-3 ring-2 ring-card"
                                    />
                                )}
                                {item.match === '/lines' && (
                                    <DownDot
                                        count={down.length}
                                        className="absolute -top-1 -right-1 ring-card"
                                    />
                                )}
                            </span>
                            {item.title}
                        </Link>
                    ))}
                </nav>
            )}
        </div>
    );
}
