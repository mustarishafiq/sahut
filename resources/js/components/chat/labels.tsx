import { hue } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Label } from '@/types/chat';

/** A label on a chat, in a colour taken from its name, so it looks the same everywhere. */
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
                'inline-flex max-w-40 items-center gap-1 rounded-full bg-(--who-soft) px-1.5 py-px text-2xs font-medium text-(--who-ink)',
                className,
            )}
        >
            <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full bg-(--who-ink)"
            />
            <span className="truncate">{label.name}</span>
        </span>
    );
}
