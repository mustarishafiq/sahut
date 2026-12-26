import { cn } from '@/lib/utils';
import type { Bubble } from '@/types/chat';
import { t } from '@/lib/i18n';

/** Reactions sit on the bubble's bottom edge, as in WhatsApp; hovering says who. */
export function Reactions({
    list,
    mine,
}: {
    list: Bubble['reactions'];
    mine: boolean;
}) {
    const emojis = [...new Set(list.map((r) => r.emoji))];
    const who = list
        .map((r) => `${r.by ?? t('Someone')} ${r.emoji}`)
        .join(', ');

    return (
        <span
            title={who}
            aria-label={t('Reactions: :who', { who })}
            className={cn(
                'absolute -bottom-3.5 inline-flex items-center gap-0.5 rounded-full border bg-card px-1.5 py-0.5 text-sm leading-none shadow-sm',
                mine ? 'right-2.5' : 'left-2.5',
            )}
        >
            {emojis.map((e) => (
                <span key={e}>{e}</span>
            ))}
            {list.length > 1 && (
                <span className="ml-0.5 text-2xs text-muted-foreground tabular-nums">
                    {list.length}
                </span>
            )}
        </span>
    );
}
