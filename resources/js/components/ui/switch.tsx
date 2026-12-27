import { useId } from 'react';
import { cn } from '@/lib/utils';

/** On or off, at once. Give it a label, or the id of the words beside it. */
export function Switch({
    on,
    onFlip,
    disabled,
    label,
    labelledBy,
}: {
    on: boolean;
    onFlip: () => void;
    disabled?: boolean;
    label?: string;
    labelledBy?: string;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={label}
            aria-labelledby={labelledBy}
            disabled={disabled}
            onClick={onFlip}
            className={cn(
                'relative h-7 w-12 shrink-0 rounded-full transition-colors after:absolute after:-inset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60',
                on ? 'bg-primary' : 'bg-foreground/20',
            )}
        >
            <span
                className={cn(
                    'absolute top-1 left-1 size-5 rounded-full bg-white shadow-sm transition-transform dark:bg-card',
                    on && 'translate-x-5',
                )}
            />
        </button>
    );
}

/** What a switch does, in words, with the switch at the end of the row. */
export function SwitchRow({
    title,
    hint,
    className,
    ...rest
}: {
    title: React.ReactNode;
    hint?: React.ReactNode;
    className?: string;
    on: boolean;
    onFlip: () => void;
    disabled?: boolean;
}) {
    const id = useId();

    return (
        <div className={cn('flex min-h-14 items-center gap-4 py-3', className)}>
            <div className="min-w-0 flex-1">
                <p id={id} className="text-base leading-snug font-medium">
                    {title}
                </p>
                {hint && (
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        {hint}
                    </p>
                )}
            </div>
            <Switch labelledBy={id} {...rest} />
        </div>
    );
}
