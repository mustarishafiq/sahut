import { Link, usePage } from '@inertiajs/react';
import { ChevronLeft } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Settings pages by component: their name, and whether they need the whole width. */
const pages: Record<string, { title: string; wide?: boolean; back?: string }> =
    {
        'settings/account': { title: t('Account') },
        'settings/security': {
            title: t('Password and sign-in'),
            back: '/settings/account',
        },
        'settings/lines': { title: t('Lines'), wide: true },
        'settings/team': { title: t('Team') },
        'settings/labels': { title: t('Labels and tickets') },
        'settings/auto-tickets': { title: t('Labels and tickets') },
        'settings/connections': { title: t('Connections') },
        'settings/system': { title: t('System') },
    };

const tabs = [
    { title: t('Labels'), href: '/settings/labels' },
    { title: t('Auto-tickets'), href: '/settings/auto-tickets' },
];

/** One settings page: the way back to the list, its name, and its content in one column. */
export default function SettingsLayout({ children }: PropsWithChildren) {
    const { component } = usePage();
    const page = pages[component];

    if (!page) {
        return children;
    }

    const back = page.back ?? '/settings';

    return (
        <div
            className={cn(
                'mx-auto w-full px-4 pt-4 pb-10 md:px-8 md:pt-6',
                page.wide ? 'max-w-[84rem]' : 'max-w-3xl',
            )}
        >
            <Link
                href={back}
                className="-ml-1.5 inline-flex h-10 items-center gap-1 rounded-lg pr-3 pl-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
                <ChevronLeft className="size-4" />
                {page.back ? t('Account') : t('Settings')}
            </Link>

            {/* Pages may put an action level with the title (absolute, top right). */}
            <div className="relative mt-1">
                <h1 className="text-2xl leading-9 font-semibold tracking-tight">
                    {page.title}
                </h1>

                {page.title === t('Labels and tickets') && (
                    <nav
                        aria-label={page.title}
                        className="segment mt-5 w-full sm:w-80"
                    >
                        {tabs.map((tab) => {
                            const on = component === tab.href.replace('/', '');

                            return (
                                <Link
                                    key={tab.href}
                                    href={tab.href}
                                    prefetch
                                    aria-current={on ? 'page' : undefined}
                                    className={cn(
                                        'flex h-9 flex-1 items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
                                        on &&
                                            'bg-card text-foreground shadow-[0_1px_2px_rgb(20_30_28/0.14)] dark:bg-foreground/10',
                                    )}
                                >
                                    {tab.title}
                                </Link>
                            );
                        })}
                    </nav>
                )}

                <div className={cn('mt-7', !page.wide && 'space-y-12')}>
                    {children}
                </div>
            </div>
        </div>
    );
}
