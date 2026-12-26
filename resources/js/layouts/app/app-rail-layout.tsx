import { Link, usePage } from '@inertiajs/react';
import { ChartLine, Inbox, RadioTower, Settings, Ticket } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import AppLogoIcon from '@/components/app-logo-icon';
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
import { initials } from '@/lib/chat';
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

/** A red light on Lines while any linked number is off. */
function DownDot({ count }: { count: number }) {
    return (
        <AnimatePresence>
            {count > 0 && (
                <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="absolute -top-0.5 -right-0.5 grid size-3 place-items-center"
                    aria-label={`${count} ${count === 1 ? 'line' : 'lines'} disconnected`}
                >
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive/60" />
                    <span className="relative size-2.5 rounded-full bg-destructive ring-2 ring-sidebar" />
                </motion.span>
            )}
        </AnimatePresence>
    );
}

function Badge({ count }: { count: number }) {
    if (count < 1) {
        return null;
    }

    return (
        <motion.span
            key={count}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 700, damping: 22 }}
            className="absolute -top-1 -right-1 min-w-4.5 rounded-full bg-lamp px-1 text-center text-[0.625rem] leading-4.5 font-semibold text-[#2b1d00] tabular-nums ring-2 ring-sidebar"
        >
            {count > 99 ? '99+' : count}
        </motion.span>
    );
}

/**
 * The room: a narrow rail of places on the left (a glass bar at the bottom on phones),
 * and the work filling the rest.
 */
export default function AppRailLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const { url, props, component } = usePage();
    const user = props.auth.user;
    const unread = props.unreadTotal ?? 0;
    const down = props.linesDown?.length ?? 0;
    const active = (item: Item) => url.startsWith(item.match);

    return (
        <div className="flex h-dvh overflow-hidden bg-background">
            <nav
                aria-label="Main"
                className="hidden w-16 shrink-0 flex-col items-center border-r bg-sidebar py-3 md:flex"
            >
                <Link href="/inbox" aria-label="Sahut" className="mb-5">
                    <AppLogoIcon className="size-9" />
                </Link>

                <ul className="flex flex-1 flex-col items-center gap-1.5">
                    {items.map((item) => (
                        <li
                            key={item.title}
                            className={cn(
                                // Settings sit with the account, apart from the work pages.
                                item.match === '/settings' && 'mt-auto mb-2',
                            )}
                        >
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Link
                                        href={item.href}
                                        prefetch
                                        aria-current={
                                            active(item) ? 'page' : undefined
                                        }
                                        className={cn(
                                            'relative isolate flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                            active(item) && 'text-foreground',
                                        )}
                                    >
                                        <item.icon
                                            className="size-[1.15rem]"
                                            strokeWidth={
                                                active(item) ? 2.2 : 1.8
                                            }
                                        />
                                        {active(item) && (
                                            <motion.span
                                                layoutId="rail-active"
                                                transition={{
                                                    type: 'spring',
                                                    stiffness: 520,
                                                    damping: 38,
                                                }}
                                                className="absolute inset-0 -z-10 rounded-xl bg-card shadow-[0_1px_2px_rgb(16_24_36/0.08),inset_0_0_0_1px_var(--border)]"
                                            />
                                        )}
                                        {item.match === '/inbox' && (
                                            <Badge count={unread} />
                                        )}
                                        {item.match === '/lines' && (
                                            <DownDot count={down} />
                                        )}
                                        <span className="sr-only">
                                            {item.title}
                                        </span>
                                    </Link>
                                </TooltipTrigger>
                                <TooltipContent side="right">
                                    {item.title}
                                </TooltipContent>
                            </Tooltip>
                        </li>
                    ))}
                </ul>

                {user && (
                    <DropdownMenu>
                        <DropdownMenuTrigger
                            className="flex size-9 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background ring-offset-2 ring-offset-sidebar focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            aria-label="Account"
                        >
                            {initials(user.name)}
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            side="right"
                            align="end"
                            className="min-w-60"
                        >
                            <UserMenuContent user={user} />
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </nav>

            <main className="flex min-w-0 flex-1 flex-col overflow-y-auto pb-16 md:pb-0">
                <motion.div
                    key={component}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    {children}
                </motion.div>
            </main>

            <nav
                aria-label="Main"
                className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-stretch border-t glass-bar pb-[env(safe-area-inset-bottom)] md:hidden"
            >
                {items.map((item) => (
                    <Link
                        key={item.title}
                        href={item.href}
                        aria-current={active(item) ? 'page' : undefined}
                        className={cn(
                            'flex flex-1 flex-col items-center justify-center gap-1 text-2xs font-medium text-muted-foreground',
                            active(item) && 'text-foreground',
                        )}
                    >
                        <span className="relative">
                            <item.icon className="size-5" />
                            {item.match === '/inbox' && (
                                <Badge count={unread} />
                            )}
                            {item.match === '/lines' && (
                                <DownDot count={down} />
                            )}
                        </span>
                        {item.title}
                    </Link>
                ))}
            </nav>
        </div>
    );
}
