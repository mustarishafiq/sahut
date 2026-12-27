import { Form } from '@inertiajs/react';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { panelDanger } from '@/components/panel';
import { SecurityRow } from '@/components/settings/security-row';
import TwoFactorRecoveryCodes from '@/components/two-factor-recovery-codes';
import TwoFactorSetupModal from '@/components/two-factor-setup-modal';
import { Button } from '@/components/ui/button';
import { useTwoFactorAuth } from '@/hooks/use-two-factor-auth';
import { disable, enable } from '@/routes/two-factor';
import { t } from '@/lib/i18n';

export type Props = {
    canManageTwoFactor?: boolean;
    requiresConfirmation?: boolean;
    twoFactorEnabled?: boolean;
};

export default function ManageTwoFactor(props: Props) {
    const requiresConfirmation = props.requiresConfirmation ?? false;
    const twoFactorEnabled = props.twoFactorEnabled ?? false;

    const {
        qrCodeSvg,
        hasSetupData,
        manualSetupKey,
        clearSetupData,
        clearTwoFactorAuthData,
        fetchSetupData,
        recoveryCodesList,
        fetchRecoveryCodes,
        errors,
    } = useTwoFactorAuth();
    const [open, setOpen] = useState(false);
    const [showSetupModal, setShowSetupModal] = useState<boolean>(false);
    const prevTwoFactorEnabled = useRef(twoFactorEnabled);

    useEffect(() => {
        if (prevTwoFactorEnabled.current && !twoFactorEnabled) {
            clearTwoFactorAuthData();
        }

        prevTwoFactorEnabled.current = twoFactorEnabled;
    }, [twoFactorEnabled, clearTwoFactorAuthData]);

    if (!(props.canManageTwoFactor ?? false)) {
        return null;
    }

    const setUp = () => {
        setOpen(false);
        setShowSetupModal(true);
    };

    return (
        <>
            <SecurityRow
                icon={ShieldCheck}
                title={t('Two-step sign-in')}
                now={
                    twoFactorEnabled
                        ? t('On: your phone gives a code each time')
                        : t('Off')
                }
                good={twoFactorEnabled}
                hint={t(
                    'After your password, Sahut asks for a code from an authenticator app on your phone. A stolen password alone is then no use.',
                )}
                open={open}
                onOpenChange={setOpen}
            >
                {twoFactorEnabled ? (
                    <>
                        <TwoFactorRecoveryCodes
                            recoveryCodesList={recoveryCodesList}
                            fetchRecoveryCodes={fetchRecoveryCodes}
                            errors={errors}
                        />
                        <Form
                            {...disable.form()}
                            className="-mx-3 border-t pt-2"
                        >
                            {({ processing }) => (
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className={panelDanger}
                                >
                                    <ShieldOff />
                                    {t('Turn off two-step sign-in')}
                                </button>
                            )}
                        </Form>
                    </>
                ) : hasSetupData ? (
                    <Button className="h-12 lg:h-10" onClick={setUp}>
                        {t('Continue setup')}
                    </Button>
                ) : (
                    <Form {...enable.form()} onSuccess={setUp}>
                        {({ processing }) => (
                            <Button
                                type="submit"
                                className="h-12 w-full lg:h-10"
                                disabled={processing}
                            >
                                {t('Turn on')}
                            </Button>
                        )}
                    </Form>
                )}
            </SecurityRow>

            <TwoFactorSetupModal
                isOpen={showSetupModal}
                onClose={() => setShowSetupModal(false)}
                requiresConfirmation={requiresConfirmation}
                twoFactorEnabled={twoFactorEnabled}
                qrCodeSvg={qrCodeSvg}
                manualSetupKey={manualSetupKey}
                clearSetupData={clearSetupData}
                fetchSetupData={fetchSetupData}
                errors={errors}
            />
        </>
    );
}
