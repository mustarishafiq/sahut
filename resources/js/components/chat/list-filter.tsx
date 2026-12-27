import { LineDot } from '@/components/chat/line';
import { Choices, FilterChips, FilterPanel } from '@/components/filter-panel';
import { t, tn } from '@/lib/i18n';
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
    const on = activeFilters({ filters, devices, labels }).length;

    return (
        <FilterPanel
            hint={t('Choose which chats the list shows.')}
            active={on}
            done={
                found === 0
                    ? t('No chats match')
                    : tn(found, 'Show :count chat', 'Show :count chats')
            }
            onClear={() => onChange({ view: 'open', line: null, label: null })}
        >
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
                                    <span className="truncate">{l.name}</span>,
                                ] as const,
                        ),
                    ]}
                    onPick={(label) => onChange({ label })}
                />
            )}
        </FilterPanel>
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

/** What narrows the list now, each with a way to drop it. */
export function ActiveFilters({ onChange, ...props }: Props) {
    return (
        <FilterChips
            className="mt-3"
            filters={activeFilters(props).map((f) => ({
                name: f.name,
                onRemove: () => onChange(f.clear),
            }))}
        />
    );
}
