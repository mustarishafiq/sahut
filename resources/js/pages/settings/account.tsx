import { Form, Head, Link, usePage } from '@inertiajs/react';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import AppearanceTabs from '@/components/appearance-tabs';
import DeleteUser from '@/components/delete-user';
import { PhotoBanner } from '@/components/customers/photo';
import InputError from '@/components/input-error';
import { LanguageSwitch } from '@/components/language';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { roleName } from '@/lib/roles';
import { send } from '@/routes/verification';

export default function Account({
    mustVerifyEmail,
    status,
    twoFactor,
}: {
    twoFactor: boolean;
    mustVerifyEmail: boolean;
    status?: string;
}) {
    const { auth, staffPhotos } = usePage().props;

    return (
        <>
            <Head title={t('Account')} />

            <section className="@container overflow-hidden rounded-2xl border bg-card">
                <PhotoBanner
                    wide
                    url="/settings/account/photo"
                    name={auth.user.name}
                    photo={staffPhotos[auth.user.id] ?? null}
                >
                    <div className="max-w-full min-w-0 text-center @3xl:flex-1 @3xl:text-left">
                        <h2 className="text-2xl leading-tight font-semibold tracking-tight break-words">
                            {auth.user.name}
                        </h2>
                        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                            {roleName[auth.user.role]}
                        </p>
                    </div>
                </PhotoBanner>

                <Form
                    {...ProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="space-y-4 border-t px-4 py-5 sm:px-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="name">{t('Name')}</Label>

                                <Input
                                    id="name"
                                    className="h-11 lg:h-10"
                                    defaultValue={auth.user.name}
                                    name="name"
                                    required
                                    autoComplete="name"
                                    placeholder={t('Full name')}
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.name}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">
                                    {t('Email address')}
                                </Label>

                                <Input
                                    id="email"
                                    type="email"
                                    className="h-11 lg:h-10"
                                    defaultValue={auth.user.email}
                                    name="email"
                                    required
                                    autoComplete="username"
                                    placeholder={t('Email address')}
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.email}
                                />
                            </div>

                            {mustVerifyEmail &&
                                auth.user.email_verified_at === null && (
                                    <div>
                                        <p className="text-[0.9375rem] text-muted-foreground">
                                            {t(
                                                'Your email address is not verified.',
                                            )}{' '}
                                            <Link
                                                href={send()}
                                                as="button"
                                                className="text-foreground underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current! dark:decoration-neutral-500"
                                            >
                                                {t(
                                                    'Resend the verification email.',
                                                )}
                                            </Link>
                                        </p>

                                        {status ===
                                            'verification-link-sent' && (
                                            <div className="mt-2 text-sm font-medium text-ok">
                                                {t(
                                                    'A new verification link has been sent to your email.',
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                            <Button
                                size="lg"
                                className="h-12 max-sm:w-full lg:h-10"
                                disabled={processing}
                                data-test="update-profile-button"
                            >
                                {t('Save')}
                            </Button>
                        </>
                    )}
                </Form>
            </section>

            <section className="divide-y rounded-2xl border bg-card">
                <Choice
                    title={t('Language')}
                    hint={t(
                        'Only for you. Messages to customers are not translated.',
                    )}
                >
                    <LanguageSwitch className="max-sm:w-full" />
                </Choice>
                <Choice
                    title={t('Appearance')}
                    hint={t('Follow this device, or always the same.')}
                >
                    <AppearanceTabs className="max-sm:w-full" />
                </Choice>
            </section>

            <div className="divide-y overflow-hidden rounded-2xl border bg-card">
                <Link
                    href="/settings/security"
                    className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5"
                >
                    <ShieldCheck
                        className={cn(
                            'size-5 shrink-0',
                            twoFactor ? 'text-ok' : 'text-muted-foreground',
                        )}
                    />
                    <span className="min-w-0 flex-1">
                        <span className="block font-medium">
                            {t('Password and sign-in')}
                        </span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">
                            {twoFactor
                                ? t('Two-step sign-in is on.')
                                : t('Password, passkeys and two-step sign-in.')}
                        </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>

                <DeleteUser />
            </div>
        </>
    );
}

/** A setting that is picked at once: what it is on the left, the choices on the right. */
function Choice({
    title,
    hint,
    children,
}: {
    title: string;
    hint: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-5">
            <div className="min-w-0 flex-[1_1_14rem]">
                <h2 className="font-medium">{title}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
            </div>
            {children}
        </div>
    );
}
