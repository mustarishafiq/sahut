import { Form } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import AlertError from '@/components/alert-error';
import { Button } from '@/components/ui/button';
import { regenerateRecoveryCodes } from '@/routes/two-factor';
import { t } from '@/lib/i18n';

type Props = {
    recoveryCodesList: string[];
    fetchRecoveryCodes: () => Promise<void>;
    errors: string[];
};

export default function TwoFactorRecoveryCodes({
    recoveryCodesList,
    fetchRecoveryCodes,
    errors,
}: Props) {
    const [codesAreVisible, setCodesAreVisible] = useState<boolean>(false);
    const codesSectionRef = useRef<HTMLUListElement | null>(null);
    const canRegenerateCodes = recoveryCodesList.length > 0 && codesAreVisible;

    const toggleCodesVisibility = useCallback(async () => {
        if (!codesAreVisible && !recoveryCodesList.length) {
            await fetchRecoveryCodes();
        }

        setCodesAreVisible(!codesAreVisible);

        if (!codesAreVisible) {
            setTimeout(() => {
                codesSectionRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                });
            });
        }
    }, [codesAreVisible, recoveryCodesList.length, fetchRecoveryCodes]);

    useEffect(() => {
        if (!recoveryCodesList.length) {
            void fetchRecoveryCodes();
        }
    }, [recoveryCodesList.length, fetchRecoveryCodes]);

    return (
        <section>
            <h3 className="font-semibold">{t('Recovery codes')}</h3>
            <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                {t(
                    'They let you in if you lose your phone. Keep them somewhere safe; each works once.',
                )}
            </p>
            {codesAreVisible &&
                (errors?.length ? (
                    <AlertError errors={errors} />
                ) : (
                    <ul
                        ref={codesSectionRef}
                        aria-label={t('Recovery codes')}
                        aria-busy={recoveryCodesList.length === 0}
                        className="mt-3 grid gap-1.5 rounded-xl bg-foreground/[0.05] p-4 font-mono text-[0.9375rem]"
                    >
                        {recoveryCodesList.map((code) => (
                            <li key={code}>{code}</li>
                        ))}
                        {recoveryCodesList.length === 0 && (
                            <li>{t('Loading…')}</li>
                        )}
                    </ul>
                ))}
            <div className="mt-3 flex flex-wrap gap-2">
                <Button
                    variant="outline"
                    className="h-11 lg:h-10"
                    onClick={toggleCodesVisibility}
                >
                    {codesAreVisible ? t('Hide codes') : t('Show codes')}
                </Button>
                {canRegenerateCodes && (
                    <Form
                        {...regenerateRecoveryCodes.form()}
                        options={{ preserveScroll: true, preserveState: true }}
                        onSuccess={fetchRecoveryCodes}
                    >
                        {({ processing }) => (
                            <Button
                                variant="ghost"
                                type="submit"
                                className="h-11 lg:h-10"
                                disabled={processing}
                            >
                                {t('Make new codes')}
                            </Button>
                        )}
                    </Form>
                )}
            </div>
        </section>
    );
}
