import { usePage } from '@inertiajs/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/chat';
import { locale as current, t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** The languages Sahut speaks, each by its own name. Changing it loads the page again. */
export function LanguageSwitch({
    className,
    short = false,
}: {
    className?: string;
    /** BM and EN, where space is tight. */ short?: boolean;
}) {
    const { locales } = usePage().props;
    const [busy, setBusy] = useState(false);

    const pick = async (locale: string) => {
        if (locale === current) {
            return;
        }

        setBusy(true);

        try {
            await api('/locale', 'POST', { locale });
            window.location.reload();
        } catch {
            setBusy(false);
            toast.error(t('Could not change the language. Try again.'));
        }
    };

    return (
        <div
            role="radiogroup"
            aria-label={t('Language')}
            className={cn('segment inline-flex', className)}
        >
            {Object.entries(locales).map(([key, name]) => (
                <button
                    key={key}
                    type="button"
                    role="radio"
                    lang={key}
                    aria-checked={key === current}
                    aria-label={name}
                    disabled={busy}
                    onClick={() => pick(key)}
                    className={cn(
                        'h-9 flex-auto rounded-lg px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset disabled:opacity-60',
                        key === current &&
                            'bg-card text-foreground shadow-[0_1px_2px_rgb(20_30_28/0.14)] dark:bg-foreground/10',
                    )}
                >
                    {short ? (key === 'ms' ? 'BM' : key.toUpperCase()) : name}
                </button>
            ))}
        </div>
    );
}
