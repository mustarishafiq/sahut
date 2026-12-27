import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    ChartLine,
    Inbox,
    LogOut,
    Menu,
    Settings,
    Sun,
    Ticket,
    UsersRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import AppLogoIcon from '@/components/app-logo-icon';
import { StaffAvatar } from '@/components/avatar';
import { LineDot } from '@/components/chat/line';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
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
import { t, tn } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { logout } from '@/routes';
import type { User } from '@/types';

type Item = { title: string; href: string; icon: LucideIcon };

const items: Item[] = [
    { title: t('Today'), href: '/', icon: Sun },
    { title: t('Live'), href: '/live', icon: Activity },
    { title: t('Inbox'), href: '/inbox', icon: Inbox },
    { title: t('Tickets'), href: '/tickets', icon: Ticket },
    { title: t('Customers'), href: '/customers', icon: UsersRound },
    { title: t('Reports'), href: '/reports', icon: ChartLine },
];

const settings: Item = {
    title: t('Settings'),
    href: '/settings',
    icon: Settings,
};

/** A red light on Settings while any linked line is off. */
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
                    aria-label={tn(
                        count,
                        ':count line is disconnected',
                        ':count lines are disconnected',
                    )}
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
    const [path, search] = url.split('?');
    const active = (item: Item) =>
        item.href === '/' ? path === '/' : path.startsWith(item.href);
    const onLine = path.startsWith('/inbox')
        ? Number(new URLSearchParams(search).get('line'))
        : 0;
    const reading = /^\/inbox\/\d+/.test(path);

    return (
        <div className="flex h-dvh overflow-hidden bg-background">
            <nav
                aria-label={t('Main menu')}
                className="hidden w-16 shrink-0 flex-col bg-sidebar px-2.5 pt-4 pb-3 md:flex lg:w-54 lg:px-3"
            >
                <Link
                    href="/"
                    aria-label="Sahut"
                    className="mb-4 flex items-center justify-center gap-2.5 rounded-lg py-1 text-lg font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:justify-start lg:px-2.5"
                >
                    <AppLogoIcon className="size-7 shrink-0" />
                    <span className="hidden lg:inline">{t('Sahut')}</span>
                </Link>

                <ul className="flex flex-col gap-0.5">
                    {items.map((item) => (
                        <li key={item.title}>
                            <RailLink
                                item={item}
                                active={active(item)}
                                unread={unread}
                                down={0}
                            />
                        </li>
                    ))}
                </ul>

                <div className="mt-6 hidden min-h-0 flex-1 flex-col lg:flex">
                    {lines.length > 0 && (
                        <>
                            <h2 className="px-3 pb-1.5 text-xs text-muted-foreground">
                                {t('Lines')}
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
                                                        ? t(
                                                              ':name is disconnected',
                                                              {
                                                                  name: line.name,
                                                              },
                                                          )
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
                                                        {t('Off')}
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

                <div className="mt-auto mb-1">
                    <RailLink
                        item={settings}
                        active={active(settings)}
                        unread={0}
                        down={down.length}
                    />
                </div>

                {user && (
                    <DropdownMenu>
                        <DropdownMenuTrigger
                            className="flex items-center justify-center gap-2.5 rounded-[0.625rem] py-1.5 text-left text-sm font-medium transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:justify-start lg:px-2"
                            aria-label={t('Account of :name', {
                                name: user.name,
                            })}
                        >
                            <StaffAvatar person={user} className="size-8" />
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
                    aria-label={t('Main menu')}
                    className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch border-t glass-bar pb-[env(safe-area-inset-bottom)] md:hidden"
                >
                    {items.slice(0, 4).map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-current={active(item) ? 'page' : undefined}
                            className={cn(
                                barItem,
                                active(item) && 'font-semibold text-primary',
                            )}
                        >
                            <span className="relative">
                                <item.icon
                                    className="size-[1.375rem]"
                                    strokeWidth={1.8}
                                />
                                {item.href === '/inbox' && (
                                    <Badge
                                        count={unread}
                                        className="absolute -top-1.5 left-3 ring-2 ring-card"
                                    />
                                )}
                            </span>
                            <span className="max-w-full truncate px-0.5">
                                {item.title}
                            </span>
                        </Link>
                    ))}
                    <More
                        items={[...items.slice(4), settings]}
                        active={active}
                        user={user}
                        down={down.length}
                    />
                </nav>
            )}
        </div>
    );
}

const barItem =
    'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset';

/** One entry of the menu beside the work: its name on computers, a tooltip on tablets. */
function RailLink({
    item,
    active,
    unread,
    down,
}: {
    item: Item;
    active: boolean;
    unread: number;
    down: number;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Link
                    href={item.href}
                    prefetch
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                        'relative isolate flex h-11 items-center justify-center gap-3 rounded-[0.625rem] text-[0.9375rem] font-medium text-foreground/75 transition-colors hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:h-10 lg:justify-start lg:px-3',
                        active &&
                            'font-semibold text-primary hover:text-primary',
                    )}
                >
                    <item.icon
                        className="size-5 shrink-0 lg:size-[1.15rem]"
                        strokeWidth={1.8}
                    />
                    <span className="sr-only flex-1 lg:not-sr-only">
                        {item.title}
                    </span>
                    {active && (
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
                    {item.href === '/inbox' && (
                        <Badge
                            count={unread}
                            className="max-lg:absolute max-lg:top-1 max-lg:right-1"
                        />
                    )}
                    {item.href === '/settings' && (
                        <DownDot
                            count={down}
                            className="max-lg:absolute max-lg:top-2 max-lg:right-2"
                        />
                    )}
                </Link>
            </TooltipTrigger>
            <TooltipContent side="right" className="lg:hidden">
                {item.title}
            </TooltipContent>
        </Tooltip>
    );
}

/** Phones: what does not fit in the bar, in a panel. */
function More({
    items,
    active,
    user,
    down,
}: {
    items: Item[];
    active: (item: Item) => boolean;
    user: User;
    down: number;
}) {
    const [open, setOpen] = useState(false);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger
                className={cn(
                    barItem,
                    items.some(active) && 'font-semibold text-primary',
                )}
            >
                <span className="relative">
                    <Menu className="size-[1.375rem]" strokeWidth={1.8} />
                    <DownDot
                        count={down}
                        className="absolute -top-1 -right-1 ring-card"
                    />
                </span>
                {t('More')}
            </DialogTrigger>
            <DialogContent className="gap-1 p-3 pt-5">
                <DialogTitle className="flex items-center gap-3 px-3 pb-3 text-left">
                    <StaffAvatar person={user} className="size-11 text-sm" />
                    <span className="min-w-0">
                        <span className="block truncate text-base">
                            {user.name}
                        </span>
                        <span className="block truncate text-sm font-normal text-muted-foreground">
                            {user.email}
                        </span>
                    </span>
                </DialogTitle>
                <DialogDescription className="sr-only">
                    {t('More pages, and your account')}
                </DialogDescription>
                {items.map((item) => (
                    <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="flex h-13 items-center gap-4 rounded-xl px-3 text-base font-medium active:bg-foreground/[0.05]"
                    >
                        <item.icon className="size-5" strokeWidth={1.8} />
                        {item.title}
                        {item.href === '/settings' && (
                            <DownDot count={down} className="ml-auto" />
                        )}
                    </Link>
                ))}
                <Link
                    href={logout()}
                    as="button"
                    onClick={() => router.flushAll()}
                    className="flex h-13 w-full items-center gap-4 rounded-xl px-3 text-base font-medium active:bg-foreground/[0.05]"
                >
                    <LogOut className="size-5" strokeWidth={1.8} />
                    {t('Log out')}
                </Link>
            </DialogContent>
        </Dialog>
    );
}
