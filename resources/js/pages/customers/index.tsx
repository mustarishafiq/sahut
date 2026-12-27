import { Head, Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CustomerAvatar } from '@/components/avatar';
import { LabelChip } from '@/components/chat/labels';
import { LineChip, LineDot } from '@/components/chat/line';
import { Choices, FilterChips, FilterPanel } from '@/components/filter-panel';
import { SearchBox } from '@/components/search-box';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { formatPhone, listTime } from '@/lib/chat';
import { t, tn } from '@/lib/i18n';
import type { Device, Label } from '@/types/chat';

type Customer = {
    /** Their latest chat, which also names their page. */
    id: number;
    name: string;
    photo: string | null;
    company: string | null;
    phone: string | null;
    email: string | null;
    first_at: string;
    last_at: string | null;
    preview: string | null;
    lines: number[];
    labels: Label[];
};

type View = 'all' | 'open' | 'new';
type Filters = { view: View; label: number | null; q: string };

type Props = {
    customers: {
        data: Customer[];
        total: number;
        from: number | null;
        to: number | null;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    counts: Record<View, number>;
    filters: Filters;
    labels: Label[];
    devices: Pick<Device, 'id' | 'name' | 'color'>[];
};

/** Name, last words, lines, labels: the same tracks for the head and every row. */
const tracks =
    'lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,1fr)_4.5rem] lg:items-center lg:gap-5';

/** Everyone who has written, one row per person however many lines they used. */
export default function Customers(props: Props) {
    const { customers, counts, filters, labels } = props;
    const devices = new Map(props.devices.map((d) => [d.id, d]));
    const label = labels.find((l) => l.id === filters.label);

    const go = (next: Partial<Filters>) => {
        const f = { ...filters, ...next };
        const p = new URLSearchParams();

        if (f.view !== 'all') {
            p.set('view', f.view);
        }

        if (f.label) {
            p.set('label', String(f.label));
        }

        if (f.q) {
            p.set('q', f.q);
        }

        router.get(
            `/customers${p.size ? `?${p}` : ''}`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    return (
        <>
            <Head title={t('Customers')} />

            <div className="mx-auto w-full max-w-[84rem] px-4 pt-5 pb-10 md:px-8 md:pt-8">
                <header className="flex flex-wrap items-center gap-3">
                    <h1 className="mr-auto text-2xl font-semibold tracking-tight">
                        {t('Customers')}
                    </h1>
                    {labels.length > 0 && (
                        <FilterPanel
                            hint={t('Choose which customers the list shows.')}
                            active={label ? 1 : 0}
                            done={
                                customers.total === 0
                                    ? t('Nobody found')
                                    : tn(
                                          customers.total,
                                          'Show :count customer',
                                          'Show :count customers',
                                      )
                            }
                            onClear={() => go({ label: null })}
                        >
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
                                onPick={(id) => go({ label: id })}
                            />
                        </FilterPanel>
                    )}
                    <SearchBox
                        value={filters.q}
                        onChange={(q) => go({ q })}
                        label={t('Search customers')}
                        placeholder={t('Name, number, company or note')}
                        className="w-full md:w-80"
                    />
                </header>

                <Segmented
                    id="customers-view"
                    label={t('Which customers')}
                    large
                    className="mt-3 sm:w-fit sm:[&>button]:px-4"
                    value={filters.view}
                    options={[
                        {
                            key: 'all',
                            label: t('Everyone'),
                            count: counts.all,
                        },
                        {
                            key: 'open',
                            label: t('Talking now'),
                            count: counts.open,
                        },
                        { key: 'new', label: t('New'), count: counts.new },
                    ]}
                    onChange={(view) => go({ view })}
                />
                <FilterChips
                    className="mt-3"
                    filters={
                        label
                            ? [
                                  {
                                      name: label.name,
                                      onRemove: () => go({ label: null }),
                                  },
                              ]
                            : []
                    }
                />

                {customers.data.length === 0 ? (
                    <div className="mt-4 grid place-items-center rounded-2xl border bg-card px-6 py-16 text-center">
                        <h2 className="text-lg font-semibold">
                            {counts.all === 0
                                ? t('No customers yet')
                                : t('Nobody found')}
                        </h2>
                        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                            {counts.all === 0
                                ? t(
                                      'Anyone who writes to one of your lines is kept here by themselves.',
                                  )
                                : t(
                                      'Try part of a name or number, or look under Everyone.',
                                  )}
                        </p>
                    </div>
                ) : (
                    <div className="mt-4 overflow-hidden rounded-2xl border bg-card">
                        <div
                            aria-hidden
                            className={`hidden border-b px-5 py-3 text-sm text-muted-foreground ${tracks}`}
                        >
                            <span>{t('Customer')}</span>
                            <span>{t('Last message')}</span>
                            <span>{t('Line')}</span>
                            <span>{t('Labels')}</span>
                            <span className="text-right">{t('When')}</span>
                        </div>
                        <ul className="divide-y">
                            {customers.data.map((c) => (
                                <Row
                                    key={c.id}
                                    customer={c}
                                    lines={c.lines.flatMap(
                                        (id) => devices.get(id) ?? [],
                                    )}
                                />
                            ))}
                        </ul>
                    </div>
                )}

                {(customers.prev_page_url || customers.next_page_url) && (
                    <nav
                        aria-label={t('Pages')}
                        className="mt-4 flex items-center justify-between gap-3 text-sm text-muted-foreground"
                    >
                        <span className="tabular-nums">
                            {t(':from to :to of :total', {
                                from: customers.from,
                                to: customers.to,
                                total: customers.total,
                            })}
                        </span>
                        <span className="flex gap-2">
                            <Page
                                href={customers.prev_page_url}
                                label={t('Previous page')}
                            >
                                <ChevronLeft />
                            </Page>
                            <Page
                                href={customers.next_page_url}
                                label={t('Next page')}
                            >
                                <ChevronRight />
                            </Page>
                        </span>
                    </nav>
                )}
            </div>
        </>
    );
}

function Row({
    customer: c,
    lines,
}: {
    customer: Customer;
    lines: Pick<Device, 'id' | 'name' | 'color'>[];
}) {
    const contact = c.phone ? formatPhone(c.phone) : c.email;

    return (
        <li
            className={`relative px-4 py-3 transition-colors hover:bg-foreground/[0.025] lg:px-5 ${tracks}`}
        >
            <div className="flex min-w-0 items-center gap-3">
                <CustomerAvatar name={c.name} photo={c.photo} />
                <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                        <Link
                            href={`/customers/${c.id}`}
                            prefetch
                            className="min-w-0 flex-1 truncate text-base leading-snug font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                        >
                            {c.name}
                        </Link>
                        <span className="shrink-0 text-sm text-muted-foreground tabular-nums lg:hidden">
                            {listTime(c.last_at)}
                        </span>
                    </div>
                    <p className="truncate text-[0.9375rem] text-muted-foreground tabular-nums">
                        {c.company ?? contact}
                    </p>
                </div>
            </div>
            <p className="truncate text-[0.9375rem] text-muted-foreground max-lg:hidden">
                {c.preview}
            </p>
            <div className="flex min-w-0 items-center gap-2.5 max-lg:hidden">
                {lines.length === 1 ? (
                    <LineChip device={lines[0]} className="text-sm" />
                ) : (
                    <span
                        className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground"
                        title={lines.map((l) => l.name).join(', ')}
                    >
                        {lines.map((l) => (
                            <LineDot key={l.id} color={l.color} />
                        ))}
                        <span className="truncate">
                            {t(':count lines', { count: lines.length })}
                        </span>
                    </span>
                )}
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 max-lg:mt-1.5 max-lg:pl-15 max-lg:empty:hidden">
                {c.labels.slice(0, 2).map((l) => (
                    <LabelChip key={l.id} label={l} />
                ))}
                {c.labels.length > 2 && (
                    <span className="text-sm text-muted-foreground tabular-nums">
                        +{c.labels.length - 2}
                    </span>
                )}
            </div>
            <span className="text-right text-sm text-muted-foreground tabular-nums max-lg:hidden">
                {listTime(c.last_at)}
            </span>
        </li>
    );
}

function Page({
    href,
    label,
    children,
}: {
    href: string | null;
    label: string;
    children: React.ReactNode;
}) {
    return href ? (
        <Button asChild variant="outline" size="icon">
            <Link href={href} aria-label={label} preserveState>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="icon" disabled aria-label={label}>
            {children}
        </Button>
    );
}
