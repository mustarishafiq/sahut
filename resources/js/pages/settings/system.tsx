import { Deferred, Head } from '@inertiajs/react';
import { Alerts } from '@/components/settings/alerts';
import { SystemCheck } from '@/components/settings/system-check';
import { Skeleton } from '@/components/ui/skeleton';
import { t } from '@/lib/i18n';
import type { AlertSettings, SystemCheckGroup } from '@/types/chat';

/** Who is told when something breaks, and what the server still needs. */
export default function System({
    alerts,
    check,
}: {
    alerts: AlertSettings;
    /** Comes after the page, as it asks the gateway and the disk. */
    check?: { groups: SystemCheckGroup[]; at: string };
}) {
    return (
        <>
            <Head title={t('System')} />
            <Deferred
                data="check"
                fallback={<Skeleton className="h-40 rounded-2xl" />}
            >
                {check ? (
                    <SystemCheck groups={check.groups} checked_at={check.at} />
                ) : null}
            </Deferred>
            <Alerts alerts={alerts} />
        </>
    );
}
