// Components
import { Form, Head } from '@inertiajs/react';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { logout } from '@/routes';
import { send } from '@/routes/verification';
import { t } from '@/lib/i18n';

export default function VerifyEmail({ status }: { status?: string }) {
    return (
        <>
            <Head title={t('Email verification')} />

            {status === 'verification-link-sent' && (
                <div className="mb-5 rounded-lg bg-bubble-out px-3.5 py-2.5 text-sm">
                    {t(
                        'A new verification link has been sent to the email address of your account.',
                    )}
                </div>
            )}

            <Form {...send.form()} className="grid gap-5">
                {({ processing }) => (
                    <>
                        <Button disabled={processing}>
                            {processing && <Spinner />}
                            {t('Resend verification email')}
                        </Button>

                        <TextLink
                            href={logout()}
                            className="w-fit text-[0.9375rem]"
                        >
                            {t('Log out')}
                        </TextLink>
                    </>
                )}
            </Form>
        </>
    );
}

VerifyEmail.layout = {
    title: t('Check your email'),
    description: t(
        'We sent you a link. Open it to finish setting up your account.',
    ),
};
