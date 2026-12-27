import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Something to do with the thing a panel is about: an icon and a verb, the whole row a button or link. */
export const panelAction =
    'flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] font-medium transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:h-10 [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground';

export const panelDanger = cn(
    panelAction,
    'text-destructive [&_svg]:text-destructive',
);

/** A name and its value, inside a dl. */
export function Fact({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex min-h-12 items-center justify-between gap-4 py-1.5">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right break-words">{children}</dd>
        </div>
    );
}

/** Things few people need, folded away at the end of a card. */
export function Fold({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <details className="group/fold border-t">
            <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 px-4 text-[0.9375rem] font-medium transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5 [&::-webkit-details-marker]:hidden">
                <span className="flex-1">{title}</span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open/fold:rotate-180" />
            </summary>
            <div className="px-4 pb-4 text-[0.9375rem] sm:px-5">{children}</div>
        </details>
    );
}
