import { SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { LineDot } from '@/components/chat/line';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { t, tn } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Device, Label } from '@/types/chat';

export type View = 'open' | 'mine' | 'mentions' | 'done' | 'all';
export type Filters = {
    view: View;
    line: number | null;
    label: number | null;
    q: string;
};

/** The views that are not on a tab: they are picked in the panel and show as a chip. */
const OTHER_VIEWS: Partial<Record<View, string>> = {
    mentions: t('Mentions you'),
    all: t('All chats'),
};

type Props = {
    filters: Filters;
    devices: Device[];
    labels: Label[];
    onChange: (next: Partial<Filters>) => void;
};

/** Everything that narrows the list, behind one button: a panel on phones and tablets, a dialog on computers. */
export function FilterButton({
    filters,
    devices,
    labels,
    found,
    onChange,
}: Props & { found: number }) {
    const [open, setOpen] = useState(false);
    const on = activeFilters({ filters, devices, labels }).length;

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="h-10 gap-2 px-3.5 lg:h-9">
                    <SlidersHorizontal className="text-muted-foreground" />
                    {t('Filter')}
                    {on > 0 && (
                        <span className="grid size-5 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                            {on}
                        </span>
                    )}
                </Button>
            </DialogTrigger>
            <DialogContent className="gap-6 lg:max-w-md">
                <div className="pr-8">
                    <DialogTitle>{t('Filter')}</DialogTitle>
                    <DialogDescription className="sr-only">
                        {t('Choose which chats the list shows.')}
                    </DialogDescription>
                </div>

                <Choices
                    title={t('Show')}
                    value={filters.view}
                    options={[
                        ['open', t('Open')],
                        ['mine', t('Mine')],
                        ['done', t('Done')],
                        ['mentions', OTHER_VIEWS.mentions],
                        ['all', OTHER_VIEWS.all],
                    ]}
                    onPick={(view) => onChange({ view })}
                />
                {devices.length > 1 && (
                    <Choices
                        title={t('Line')}
                        value={filters.line}
                        options={[
                            [null, t('All lines')],
                            ...devices.map(
                                (d) =>
                                    [
                                        d.id,
                                        <>
                                            <LineDot
                                                color={d.color}
                                                className="size-2.5"
                                            />
                                            <span className="truncate">
                                                {d.name}
                                            </span>
                                        </>,
                                    ] as const,
                            ),
                        ]}
                        onPick={(line) => onChange({ line })}
                    />
                )}
                {labels.length > 0 && (
                    <Choices
                        title={t('Label')}
                        value={filters.label}
                        options={[
                            [null, t('Any label')],
                            ...labels.map(
                                (l) =>
                                    [
                                        l.id,
                                        <span className="truncate">
                                            {l.name}
                                        </span>,
                                    ] as const,
                            ),
                        ]}
                        onPick={(label) => onChange({ label })}
                    />
                )}

                {/* In reach however long the list of labels is. */}
                <div className="sticky -bottom-6 -mx-6 -mb-6 flex gap-2 bg-popover px-6 pt-3 pb-6">
                    {on > 0 && (
                        <Button
                            variant="outline"
                            size="lg"
                            className="h-12 lg:h-10"
                            onClick={() =>
                                onChange({
                                    view: 'open',
                                    line: null,
                                    label: null,
                                })
                            }
                        >
                            {t('Clear')}
                        </Button>
                    )}
                    <Button
                        size="lg"
                        className="h-12 min-w-0 flex-1 lg:h-10"
                        onClick={() => setOpen(false)}
                    >
                        {found === 0
                            ? t('No chats match')
                            : tn(
                                  found,
                                  'Show :count chat',
                                  'Show :count chats',
                              )}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function Choices<K extends string | number | null>({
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

function activeFilters({ filters, devices, labels }: Omit<Props, 'onChange'>) {
    const line = devices.find((d) => d.id === filters.line);
    const label = labels.find((l) => l.id === filters.label);
    const view = OTHER_VIEWS[filters.view];
    const on: { name: string; clear: Partial<Filters> }[] = [];

    if (view) {
        on.push({ name: view, clear: { view: 'open' } });
    }

    if (line) {
        on.push({ name: line.name, clear: { line: null } });
    }

    if (label) {
        on.push({ name: label.name, clear: { label: null } });
    }

    return on;
}

/** What narrows the list now, each with a way to drop it. Nothing when nothing does. */
export function ActiveFilters(props: Props) {
    const on = activeFilters(props);

    if (on.length === 0) {
        return null;
    }

    return (
        <ul className="mt-3 flex flex-wrap gap-2">
            {on.map((f) => (
                <li key={f.name} className="max-w-full">
                    <button
                        type="button"
                        onClick={() => props.onChange(f.clear)}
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
