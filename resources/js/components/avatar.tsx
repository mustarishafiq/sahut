import { hue, initials } from '@/lib/chat';
import { cn } from '@/lib/utils';

/** A person's initials on their own soft colour. Size and text size come from className. */
export function Avatar({
    name,
    className,
}: {
    name: string;
    className?: string;
}) {
    return (
        <span
            data-who
            aria-hidden
            style={{ '--who': hue(name) } as React.CSSProperties}
            className={cn(
                'grid size-9 shrink-0 place-items-center rounded-full bg-(--who-soft) text-xs font-semibold text-(--who-ink)',
                className,
            )}
        >
            {initials(name)}
        </span>
    );
}
