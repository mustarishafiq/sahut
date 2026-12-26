import { hue } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Label } from '@/types/chat';

/** A label on a chat: a soft colour of its own, from its name. */
export function LabelChip({
    label,
    className,
}: {
    label: Pick<Label, 'name'>;
    className?: string;
}) {
    return (
        <span
            data-who
            style={{ '--who': hue(label.name) } as React.CSSProperties}
            className={cn(
                'max-w-40 min-w-0 truncate rounded-md bg-(--who-soft) px-1.5 py-px text-2xs font-medium text-(--who-ink)',
                className,
            )}
        >
            {label.name}
        </span>
    );
}
