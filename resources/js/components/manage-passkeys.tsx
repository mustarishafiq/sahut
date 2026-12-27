import { router } from '@inertiajs/react';
import { Fingerprint } from 'lucide-react';
import { useState } from 'react';
import { destroy } from '@/actions/Laravel/Passkeys/Http/Controllers/PasskeyRegistrationController';
import PasskeyItem from '@/components/passkey-item';
import PasskeyRegistration from '@/components/passkey-register';
import { SecurityRow } from '@/components/settings/security-row';
import type { Passkey } from '@/types/auth';
import { t, tn } from '@/lib/i18n';

export type Props = {
    canManagePasskeys?: boolean;
    passkeys?: Passkey[];
};

export default function ManagePasskeys(props: Props) {
    const passkeys = props.passkeys ?? [];
    const [open, setOpen] = useState(false);

    const handleDelete = (id: number, onError: () => void) => {
        router.delete(destroy.url(id), {
            preserveScroll: true,
            onError,
        });
    };

    const handleRegisterSuccess = () => {
        router.reload();
    };

    if (!(props.canManagePasskeys ?? false)) {
        return null;
    }

    return (
        <SecurityRow
            icon={Fingerprint}
            title={t('Fingerprint or face')}
            now={
                passkeys.length > 0
                    ? tn(passkeys.length, ':count passkey', ':count passkeys')
                    : t('None yet')
            }
            good={passkeys.length > 0}
            hint={t(
                'Sign in with your fingerprint, face or screen lock instead of a password. This is called a passkey.',
            )}
            open={open}
            onOpenChange={setOpen}
        >
            {passkeys.length > 0 && (
                <ul className="divide-y border-y">
                    {passkeys.map((passkey) => (
                        <PasskeyItem
                            key={passkey.id}
                            passkey={passkey}
                            onDelete={handleDelete}
                        />
                    ))}
                </ul>
            )}
            <PasskeyRegistration onSuccess={handleRegisterSuccess} />
        </SecurityRow>
    );
}
