import { Link } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { Avatar } from '@/components/avatar';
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
            <div className="flex w-full flex-col lg:w-[47%] lg:px-10 lg:py-10">
                {/* On phones and tablets the sample chat sits on top, as a banner. */}
                <div className="rounded-b-3xl bg-bubble-out/60 px-5 pt-5 pb-7 sm:px-10 lg:mx-auto lg:w-full lg:max-w-sm lg:bg-transparent lg:p-0">
                    <div className="mx-auto w-full max-w-sm">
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
                        <div
                            aria-hidden
                            className="mt-6 flex items-end gap-2.5 lg:hidden"
                        >
                            <Face />
                            <div className="flex min-w-0 flex-1 flex-col gap-2">
                                <Line>{t('Is my bike ready?')}</Line>
                                <Line mine>
                                    {t('It is. Come by any time before 7.')}
                                </Line>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mx-auto flex w-full max-w-sm flex-1 flex-col px-5 pb-6 sm:px-0 lg:pb-0">
                    <main className="flex flex-1 flex-col pt-8 pb-10 sm:justify-center sm:pt-10">
                        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-balance lg:text-3xl">
                            {title}
                        </h1>
                        {description && (
                            <p className="mt-2 text-base text-muted-foreground">
                                {description}
                            </p>
                        )}
                        <div className="mt-7 [&_[data-slot=button]]:h-12 [&_[data-slot=button]]:text-base [&_[data-slot=input]]:h-12 [&_label]:text-[0.9375rem]">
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
                        <Face />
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

function Face() {
    return (
        <Avatar
            name="Hafiz Rosli"
            className="size-10 self-start bg-card text-xs"
        />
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
                'max-w-[85%] rounded-2xl px-4 py-2.5 text-[0.9375rem] leading-snug text-balance lg:py-3 lg:text-[1.0625rem]',
                mine
                    ? 'self-end bg-primary text-primary-foreground'
                    : 'self-start bg-card',
            )}
        >
            {children}
        </p>
    );
}
