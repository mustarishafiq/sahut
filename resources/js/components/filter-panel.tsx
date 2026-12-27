import { SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Everything that narrows a list, behind one button: a panel on phones and tablets, a dialog on computers. */
export function FilterPanel({
    hint,
    active,
    done,
    onClear,
    children,
}: {
    /** What the panel is for, for screen readers. */
    hint: string;
    /** How many filters are on. */
    active: number;
    /** The words on the button that closes the panel, such as "Show 6 chats". */
    done: string;
    onClear: () => void;
    children: React.ReactNode;
}) {
    const [open, setOpen] = useState(false);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="h-10 gap-2 px-3.5 lg:h-9">
                    <SlidersHorizontal className="text-muted-foreground" />
                    {t('Filter')}
                    {active > 0 && (
                        <span className="grid size-5 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                            {active}
                        </span>
                    )}
                </Button>
            </DialogTrigger>
            <DialogContent className="gap-6 lg:max-w-md">
                <div className="pr-8">
                    <DialogTitle>{t('Filter')}</DialogTitle>
                    <DialogDescription className="sr-only">
                        {hint}
                    </DialogDescription>
                </div>
                {children}
                {/* In reach however long the lists are. */}
                <div className="sticky -bottom-6 -mx-6 -mb-6 flex gap-2 bg-popover px-6 pt-3 pb-6">
                    {active > 0 && (
                        <Button
                            variant="outline"
                            size="lg"
                            className="h-12 lg:h-10"
                            onClick={onClear}
                        >
                            {t('Clear')}
                        </Button>
                    )}
                    <Button
                        size="lg"
                        className="h-12 min-w-0 flex-1 lg:h-10"
                        onClick={() => setOpen(false)}
                    >
                        {done}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** One question in the panel, with words to tap. */
export function Choices<K extends string | number | null>({
    title,
    value,
    options,
    onPick,
}: {
    title: string;
    value: K;
    options: (readonly [K, React.ReactNode])[];
    onPick: (key: K) => void;
}) {
    return (
        <fieldset className="min-w-0">
            <legend className="mb-2.5 text-[0.9375rem] font-semibold">
                {title}
            </legend>
            <div className="flex flex-wrap gap-2">
                {options.map(([key, label]) => (
                    <button
                        key={String(key)}
                        type="button"
                        aria-pressed={key === value}
                        onClick={() => onPick(key)}
                        className={cn(
                            'inline-flex h-11 max-w-full items-center gap-2 rounded-full border border-input bg-card px-4 text-[0.9375rem] transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:h-9 lg:px-3.5 lg:text-sm',
                            key === value &&
                                'border-primary bg-accent font-medium hover:bg-accent',
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>
        </fieldset>
    );
}

/** What narrows a list now, each with a way to drop it. Nothing when nothing does. */
export function FilterChips({
    filters,
    className,
}: {
    filters: { name: string; onRemove: () => void }[];
    className?: string;
}) {
    if (filters.length === 0) {
        return null;
    }

    return (
        <ul className={cn('flex flex-wrap gap-2', className)}>
            {filters.map((f) => (
                <li key={f.name} className="max-w-full">
                    <button
                        type="button"
                        onClick={f.onRemove}
                        aria-label={t('Remove filter :name', { name: f.name })}
                        className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-full bg-accent pr-2.5 pl-3.5 text-sm font-medium transition-colors hover:bg-foreground/[0.09] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <span className="truncate">{f.name}</span>
                        <X className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                </li>
            ))}
        </ul>
    );
}
