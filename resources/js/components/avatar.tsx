import { Users } from 'lucide-react';
import { hue, initials } from '@/lib/chat';
import { cn } from '@/lib/utils';

/** A person's picture, or their initials on their own soft colour. Size and text size come from className. */
export function Avatar({
    name,
    photo,
    group,
    className,
}: {
    name: string;
    photo?: string | null;
    /** A group chat: people instead of initials. */
    group?: boolean;
    className?: string;
}) {
    return (
        <span
            data-who
            aria-hidden
            style={{ '--who': hue(name) } as React.CSSProperties}
            className={cn(
                'grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-(--who-soft) text-xs font-semibold text-(--who-ink)',
                className,
            )}
        >
            {photo ? (
                <img src={photo} alt="" className="size-full object-cover" />
            ) : group ? (
                <Users className="size-1/2" />
            ) : (
                initials(name)
            )}
        </span>
    );
}
