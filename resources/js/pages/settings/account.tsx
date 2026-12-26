import { Form, Head, Link, usePage } from '@inertiajs/react';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import AppearanceTabs from '@/components/appearance-tabs';
import DeleteUser from '@/components/delete-user';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { LanguageSwitch } from '@/components/language';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Auth } from '@/types';
import { send } from '@/routes/verification';

type PageProps = {
    auth: Auth;
};

export default function Account({
    mustVerifyEmail,
    status,
    twoFactor,
}: {
    twoFactor: boolean;
    mustVerifyEmail: boolean;
    status?: string;
}) {
    const { auth } = usePage<PageProps>().props;

    return (
        <>
            <Head title={t('Account')} />

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('Your details')}
                    description={t(
                        'The team sees your name beside your replies.',
                    )}
                />

                <Form
                    {...ProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <Head title={t('Account')} />
                            <div className="grid gap-2">
                                <Label htmlFor="name">{t('Name')}</Label>

                                <Input
                                    id="name"
                                    className="mt-1 block w-full"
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
                                    className="mt-1 block w-full"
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
                                        <p className="-mt-4 text-sm text-muted-foreground">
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

                            <div className="flex items-center gap-4">
                                <Button
                                    disabled={processing}
                                    data-test="update-profile-button"
                                >
                                    {t('Save')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>

            <section className="space-y-5">
                <Heading
                    variant="small"
                    title={t('Language')}
                    description={t(
                        'Only for you. Messages to customers are not translated.',
                    )}
                />
                <LanguageSwitch />
            </section>

            <section className="space-y-5">
                <Heading
                    variant="small"
                    title={t('Appearance')}
                    description={t('Follow this device, or always the same.')}
                />
                <AppearanceTabs />
            </section>

            <Link
                href="/settings/security"
                className="group flex items-center gap-4 rounded-2xl border bg-card px-5 py-4 transition-colors hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
        </>
    );
}
