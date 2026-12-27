import { Form, Head, setLayoutProps, usePage } from '@inertiajs/react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { demo } from '@/routes';
import { store } from '@/routes/login';
import { request } from '@/routes/password';
import PasskeyVerify from '@/components/passkey-verify';
import { t } from '@/lib/i18n';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

export default function Login(props: Props) {
    return usePage().props.demo ? <DemoDoor /> : <SignIn {...props} />;
}

/** The public demo has nobody to sign in: one button goes in. */
function DemoDoor() {
    setLayoutProps({
        title: t('Look around Sahut'),
        description: t(
            'A made-up motorcycle shop, busy with customers. Answer them, open tickets, change what you like.',
        ),
    });

    return (
        <>
            <Head title={t('Demo')} />
            {/* A plain link: it sets a cookie and starts over in the visitor's own copy. */}
            <Button asChild className="w-full">
                <a href={demo.url()}>{t('Enter the demo')}</a>
            </Button>
            <p className="mt-5 text-[0.9375rem] text-balance text-muted-foreground">
                {t(
                    'You get your own copy, thrown away when you leave. No message is sent to anyone.',
                )}
            </p>
        </>
    );
}

function SignIn({ status, canResetPassword }: Props) {
    return (
        <>
            <Head title={t('Log in')} />

            {status && (
                <p
                    role="status"
                    className="mb-5 rounded-lg bg-bubble-out px-3.5 py-2.5 text-sm"
                >
                    {status}
                </p>
            )}

            <Form
                {...store.form()}
                resetOnSuccess={['password']}
                className="flex flex-col gap-6"
            >
                {({ processing, errors }) => (
                    <>
                        <div className="grid gap-5">
                            <div className="grid gap-2">
                                <Label htmlFor="email">
                                    {t('Email address')}
                                </Label>
                                <Input
                                    id="email"
                                    type="email"
                                    name="email"
                                    required
                                    autoFocus
                                    tabIndex={1}
                                    autoComplete="email"
                                    placeholder="email@example.com"
                                />
                                <InputError message={errors.email} />
                            </div>

                            <div className="grid gap-2">
                                <div className="flex items-center">
                                    <Label htmlFor="password">
                                        {t('Password')}
                                    </Label>
                                    {canResetPassword && (
                                        <TextLink
                                            href={request()}
                                            className="ml-auto text-[0.9375rem]"
                                            tabIndex={5}
                                        >
                                            {t('Forgot your password?')}
                                        </TextLink>
                                    )}
                                </div>
                                <PasswordInput
                                    id="password"
                                    name="password"
                                    required
                                    tabIndex={2}
                                    autoComplete="current-password"
                                    placeholder={t('Password')}
                                />
                                <InputError message={errors.password} />
                            </div>

                            <div className="flex items-center space-x-3">
                                <Checkbox
                                    id="remember"
                                    name="remember"
                                    tabIndex={3}
                                />
                                <Label htmlFor="remember">
                                    {t('Remember me')}
                                </Label>
                            </div>

                            <Button
                                type="submit"
                                className="mt-2 w-full"
                                tabIndex={4}
                                disabled={processing}
                                data-test="login-button"
                            >
                                {processing && <Spinner />}
                                {t('Log in')}
                            </Button>
                        </div>
                    </>
                )}
            </Form>

            <div className="mt-3">
                <PasskeyVerify />
            </div>

            <p className="mt-8 text-[0.9375rem] text-balance text-muted-foreground">
                {t('No account yet? Ask the owner for an invite link.')}
            </p>
        </>
    );
}

Login.layout = {
    title: t('Welcome back'),
    description: '',
};
