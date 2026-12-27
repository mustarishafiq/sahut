import { usePage } from '@inertiajs/react';
import { Users } from 'lucide-react';
import { LineDot } from '@/components/chat/line';
import { hue, initials } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { LineColor, Person } from '@/types/chat';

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

/** A customer in a list: their picture, with a dot in the colour of the line they wrote to. */
export function CustomerAvatar({
    line,
    className,
    ...who
}: {
    name: string;
    photo: string | null;
    group?: boolean;
    /** Leave out when there is only one line to tell apart. */
    line?: LineColor;
    className?: string;
}) {
    return (
        <span className="relative shrink-0">
            <Avatar
                {...who}
                className={cn('size-12 text-[0.9375rem]', className)}
            />
            {line && (
                <LineDot
                    color={line}
                    className="absolute right-0 bottom-0 size-3 ring-2 ring-card"
                />
            )}
        </span>
    );
}

/** Someone on the team: the picture they added in Settings, or their initials. */
export function StaffAvatar({
    person,
    className,
}: {
    person: Person;
    className?: string;
}) {
    const { staffPhotos } = usePage().props;

    return (
        <Avatar
            name={person.name}
            photo={staffPhotos[person.id]}
            className={className}
        />
    );
}
