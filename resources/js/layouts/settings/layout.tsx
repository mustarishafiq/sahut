import { Link, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    BellRing,
    Bot,
    KeyRound,
    ListChecks,
    Palette,
    ShieldCheck,
    Sparkles,
    Tag,
    UserRound,
    UsersRound,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { PropsWithChildren } from 'react';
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
    const { isCurrentOrParentUrl, currentUrl } = useCurrentUrl();
    const { manager } = usePage().props.auth;
    const shown = manager ? groups : groups.slice(0, 1);
    const navRef = useRef<HTMLElement>(null);

    // On a phone the menu scrolls sideways: keep the open page in view.
    useEffect(() => {
        const nav = navRef.current;
        const link = nav?.querySelector<HTMLElement>('[aria-current="page"]');

        if (nav && link && nav.scrollWidth > nav.clientWidth) {
            nav.scrollTo({
                left:
                    link.offsetLeft -
                    nav.clientWidth / 2 +
                    link.offsetWidth / 2,
                behavior: 'smooth',
            });
        }
    }, [currentUrl]);

    return (
        <div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-10 md:py-12">
            <header className="max-w-xl">
                <h1 className="text-2xl font-semibold tracking-tight">
                    Settings
                </h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Your account, and how Sahut tells the team when something is
                    wrong.
                </p>
            </header>

            <div className="mt-8 flex flex-col gap-8 md:flex-row md:gap-12">
                <nav
                    ref={navRef}
                    aria-label="Settings"
                    className="relative -mx-5 flex gap-6 overflow-x-auto px-5 pb-1 md:mx-0 md:w-52 md:shrink-0 md:flex-col md:gap-7 md:overflow-visible md:px-0"
                >
                    {shown.map((group) => (
                        <div key={group.title} className="shrink-0">
                            <p className="px-3 text-xs font-medium text-muted-foreground">
                                {group.title}
                                <span className="ml-1.5 hidden font-normal text-muted-foreground/70 md:inline">
                                    · {group.hint}
                                </span>
                            </p>
                            <ul className="mt-2 flex gap-1 md:flex-col">
                                {group.items.map((item) => {
                                    const active = isCurrentOrParentUrl(
                                        item.href,
                                    );

                                    return (
                                        <li key={item.href}>
                                            <Link
                                                href={item.href}
                                                prefetch
                                                aria-current={
                                                    active ? 'page' : undefined
                                                }
                                                className={cn(
                                                    'relative isolate flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                                    active
                                                        ? 'font-medium text-foreground'
                                                        : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground',
                                                )}
                                            >
                                                {active && (
                                                    <motion.span
                                                        layoutId="settings-active"
                                                        className="absolute inset-0 -z-10 rounded-lg border bg-card shadow-xs"
                                                        transition={{
                                                            type: 'spring',
                                                            stiffness: 520,
                                                            damping: 38,
                                                        }}
                                                    />
                                                )}
                                                <item.icon className="size-4 shrink-0" />
                                                {item.title}
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </nav>

                <section className="min-w-0 flex-1 space-y-12 md:max-w-2xl">
                    {children}
                </section>
            </div>
        </div>
    );
}
