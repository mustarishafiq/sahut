import { Link, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    BellRing,
    Bot,
    ChevronDown,
    KeyRound,
    ListChecks,
    Palette,
    ShieldCheck,
    Sparkles,
    Tag,
    UserRound,
    UsersRound,
} from 'lucide-react';
import { useState } from 'react';
import type { PropsWithChildren } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { cn } from '@/lib/utils';

type Item = { title: string; href: string; icon: LucideIcon };

/** Personal settings first; settings that change the inbox for everyone after. */
const groups: { title: string; hint: string; items: Item[] }[] = [
    {
        title: 'My account',
        hint: 'Only you',
        items: [
            { title: 'Profile', href: '/settings/profile', icon: UserRound },
            {
                title: 'Security',
                href: '/settings/security',
                icon: ShieldCheck,
            },
            {
                title: 'Appearance',
                href: '/settings/appearance',
                icon: Palette,
            },
            { title: 'API tokens', href: '/settings/tokens', icon: KeyRound },
        ],
    },
    {
        title: 'System',
        hint: 'Everyone',
        items: [
            { title: 'Team', href: '/settings/team', icon: UsersRound },
            {
                title: 'Alerts',
                href: '/settings/alerts',
                icon: BellRing,
            },
            { title: 'Labels', href: '/settings/labels', icon: Tag },
            {
                title: 'Auto-tickets',
                href: '/settings/auto-tickets',
                icon: Sparkles,
            },
            {
                title: 'AI access',
                href: '/settings/ai-access',
                icon: Bot,
            },
            {
                title: 'System check',
                href: '/settings/system',
                icon: ListChecks,
            },
        ],
    },
];

export default function SettingsLayout({ children }: PropsWithChildren) {
    const { isCurrentOrParentUrl } = useCurrentUrl();
    const { manager } = usePage().props.auth;
    const shown = manager ? groups : groups.slice(0, 1);
    const [open, setOpen] = useState(false);
    const here = shown
        .flatMap((g) => g.items)
        .find((i) => isCurrentOrParentUrl(i.href));

    const menu = shown.map((group) => (
        <div key={group.title}>
            <p className="px-3 text-xs text-muted-foreground">
                {group.title}, {group.hint.toLowerCase()}
            </p>
            <ul className="mt-1.5 flex flex-col gap-0.5">
                {group.items.map((item) => {
                    const active = isCurrentOrParentUrl(item.href);

                    return (
                        <li key={item.href}>
                            <Link
                                href={item.href}
                                prefetch
                                onClick={() => setOpen(false)}
                                aria-current={active ? 'page' : undefined}
                                className={cn(
                                    'flex h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-9 md:text-sm',
                                    active
                                        ? 'bg-sidebar-accent font-medium text-foreground'
                                        : 'text-foreground/75 hover:bg-foreground/[0.04] hover:text-foreground',
                                )}
                            >
                                <item.icon className="size-4 shrink-0" />
                                {item.title}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </div>
    ));

    return (
        <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-8">
            <header className="max-w-xl">
                <h1 className="text-2xl font-semibold tracking-tight">
                    Settings
                </h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Your account, and how Sahut tells the team when something is
                    wrong.
                </p>
            </header>

            <div className="mt-6 flex flex-col gap-8 md:flex-row md:gap-8 lg:gap-14">
                {/* Phones: the open page's name, and the rest in a panel. */}
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogTrigger className="flex h-12 w-full items-center gap-3 rounded-xl border border-input bg-card px-4 text-[0.9375rem] font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:hidden">
                        {here && <here.icon className="size-4 shrink-0" />}
                        {here?.title ?? 'Choose a setting'}
                        <ChevronDown className="ml-auto size-4 text-muted-foreground" />
                    </DialogTrigger>
                    <DialogContent className="gap-5 p-4 pt-5">
                        <DialogTitle className="px-3">Settings</DialogTitle>
                        <DialogDescription className="sr-only">
                            Choose what to change.
                        </DialogDescription>
                        {menu}
                    </DialogContent>
                </Dialog>
                <nav
                    aria-label="Settings"
                    className="hidden w-48 shrink-0 flex-col gap-6 md:flex"
                >
                    {menu}
                </nav>

                <section className="min-w-0 flex-1 space-y-12 md:max-w-2xl">
                    {children}
                </section>
            </div>
        </div>
    );
}
