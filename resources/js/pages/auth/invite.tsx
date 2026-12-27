import { Form, Head, Link, setLayoutProps } from '@inertiajs/react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { login } from '@/routes';
import { accept } from '@/routes/invite';
import type { Role } from '@/types/auth';
import { t } from '@/lib/i18n';

type Props = {
    token: string;
    /** Null when the link is unknown, used or too old. */
    email: string | null;
    role: Role | null;
    passwordRules: string;
};

export default function Invite({ token, email, role, passwordRules }: Props) {
    setLayoutProps(
        email
            ? {
                  title: t('Join the team'),
                  description:
                      role === 'agent'
                          ? t('You are joining as an agent.')
                          : role === 'admin'
                            ? t('You are joining as an admin.')
                            : t('You are joining as an owner.'),
              }
            : {
                  title: t('This invite link no longer works'),
                  description: t(
                      'It has been used or has expired. Ask the person who sent it for a new one.',
                  ),
              },
    );

    if (!email) {
        return (
            <>
                <Head title={t('Invite link')} />
                <Button asChild className="w-full">
                    <Link href={login()}>{t('Go to log in')}</Link>
                </Button>
            </>
        );
    }

    return (
        <>
            <Head title={t('Join the team')} />
            <Form
                {...accept.form(token)}
                resetOnSuccess={['password', 'password_confirmation']}
                disableWhileProcessing
                className="flex flex-col gap-6"
            >
                {({ processing, errors }) => (
                    <>
                        <div className="grid gap-5">
                            <div className="grid gap-2">
                                <Label htmlFor="name">{t('Name')}</Label>
                                <Input
                                    id="name"
                                    type="text"
                                    required
                                    autoFocus
                                    tabIndex={1}
                                    autoComplete="name"
                                    name="name"
                                />
                                <InputError
                                    message={errors.name}
                                    className="mt-2"
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">
                                    {t('Email address')}
                                </Label>
                                <Input
                                    id="email"
                                    type="email"
                                    value={email}
                                    readOnly
                                    tabIndex={-1}
                                    autoComplete="username"
                                    className="text-muted-foreground"
                                />
                                <InputError message={errors.email} />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="password">
                                    {t('Password')}
                                </Label>
                                <PasswordInput
                                    id="password"
                                    required
                                    tabIndex={3}
                                    autoComplete="new-password"
                                    name="password"
                                    passwordrules={passwordRules}
                                />
                                <InputError message={errors.password} />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="password_confirmation">
                                    {t('Confirm password')}
                                </Label>
                                <PasswordInput
                                    id="password_confirmation"
                                    required
                                    tabIndex={4}
                                    autoComplete="new-password"
                                    name="password_confirmation"
                                    passwordrules={passwordRules}
                                />
                                <InputError
                                    message={errors.password_confirmation}
                                />
                            </div>

                            <Button
                                type="submit"
                                className="mt-2 w-full"
                                tabIndex={5}
                                data-test="register-user-button"
                            >
                                {processing && <Spinner />}
                                {t('Create account')}
                            </Button>
                        </div>

                        <div className="text-[0.9375rem] text-muted-foreground">
                            {t('Already have an account?')}{' '}
                            <TextLink href={login()} tabIndex={6}>
                                {t('Log in')}
                            </TextLink>
                        </div>
                    </>
                )}
            </Form>
        </>
    );
}
