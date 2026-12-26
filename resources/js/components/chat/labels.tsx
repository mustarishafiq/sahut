import { cn } from '@/lib/utils';
import type { Label } from '@/types/chat';

/** A label on a chat: plain grey, so only lines carry a colour. */
export function LabelChip({
    label,
    className,
}: {
    label: Pick<Label, 'name'>;
    className?: string;
}) {
    return (
        <span
            className={cn(
                'max-w-40 min-w-0 truncate rounded-md bg-foreground/[0.06] px-1.5 py-px text-2xs font-medium text-muted-foreground',
                className,
            )}
        >
            {label.name}
        </span>
    );
}
