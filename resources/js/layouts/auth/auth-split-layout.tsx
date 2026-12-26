import { Link } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { LineDot } from '@/components/chat/line';
import { LanguageSwitch } from '@/components/language';
import { cn } from '@/lib/utils';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';
import { t } from '@/lib/i18n';

/** The form on the left; on computers, a small sample of what happens inside on the right. */
export default function AuthSplitLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <div className="flex min-h-dvh bg-card">
            <div className="flex w-full flex-col px-5 py-6 sm:px-10 lg:w-[47%] lg:py-10">
                <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
                    <div className="flex items-center justify-between gap-4">
                        <Link
                            href={home()}
                            className="flex items-center gap-2.5 rounded-md text-xl font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                            <AppLogoIcon className="size-8" />
                            Sahut
                        </Link>
                        <LanguageSwitch short />
                    </div>

                    <main className="flex flex-1 flex-col justify-center py-10">
                        <h1 className="text-3xl font-semibold tracking-tight text-balance">
                            {title}
                        </h1>
                        {description && (
                            <p className="mt-2 text-[0.9375rem] text-muted-foreground">
                                {description}
                            </p>
                        )}
                        <div className="mt-8 [&_[data-slot=button]]:h-12 [&_[data-slot=button]]:text-base [&_[data-slot=input]]:h-12">
                            {children}
                        </div>
                    </main>

                    <p className="text-sm text-muted-foreground">
                        {t('Made by')}{' '}
                        <a
                            href="https://mustari.my"
                            className="underline-offset-4 hover:text-foreground hover:underline"
                        >
                            mustari.my
                        </a>
                    </p>
                </div>
            </div>

            <aside
                aria-hidden
                className="m-3 hidden flex-1 flex-col justify-center rounded-2xl bg-bubble-out/60 px-12 lg:flex xl:px-20"
            >
                <div className="flex w-full max-w-lg flex-col gap-3">
                    <div className="mb-2 flex items-center gap-3">
                        <span className="grid size-10 place-items-center rounded-full bg-card text-xs font-semibold">
                            HR
                        </span>
                        <span>
                            <span className="block leading-tight font-semibold">
                                Hafiz Rosli
                            </span>
                            <span className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                                <LineDot color="ember" />
                                {t('Workshop')}
                            </span>
                        </span>
                    </div>
                    <Line>{t('Is my bike ready?')}</Line>
                    <Line mine>{t('It is. Come by any time before 7.')}</Line>
                    <Line>{t('Great, I’ll be there this afternoon.')}</Line>
                    <p className="mt-10 max-w-sm text-xl leading-normal text-balance">
                        {t(
                            'Every WhatsApp number and mailbox your business has, answered from one place.',
                        )}
                    </p>
                </div>
            </aside>
        </div>
    );
}

function Line({
    mine,
    children,
}: {
    mine?: boolean;
    children: React.ReactNode;
}) {
    return (
        <p
            className={cn(
                'max-w-[80%] rounded-2xl px-4 py-3 text-[1.0625rem] leading-snug',
                mine
                    ? 'self-end bg-primary text-primary-foreground'
                    : 'self-start bg-card',
            )}
        >
            {children}
        </p>
    );
}
