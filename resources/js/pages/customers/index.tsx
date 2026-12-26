import { Head, Link, router } from '@inertiajs/react';
import { ChevronDown, ChevronLeft, ChevronRight, Tag } from 'lucide-react';
import { Avatar } from '@/components/avatar';
import { LineChip, LineDot } from '@/components/chat/line';
import { TicketNumber } from '@/components/chat/ticket';
import { SearchBox } from '@/components/search-box';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatPhone, listTime } from '@/lib/chat';
import { t } from '@/lib/i18n';
import type { Device, Label, TicketChip } from '@/types/chat';

type Customer = {
    /** Their latest chat, which also names their page. */
    id: number;
    name: string;
    company: string | null;
    phone: string | null;
    email: string | null;
    first_at: string;
    last_at: string | null;
    preview: string | null;
    open: boolean;
    lines: number[];
    labels: Label[];
    ticket: TicketChip | null;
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
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-semibold tracking-tight">
                        {t('Customers')}
                    </h1>
                    <SearchBox
                        value={filters.q}
                        onChange={(q) => go({ q })}
                        label={t('Search customers')}
                        placeholder={t('Name, number, company or note')}
                        className="w-full sm:w-80"
                    />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Segmented
                        id="customers-view"
                        label={t('Which customers')}
                        className="max-sm:w-full sm:[&>button]:px-3"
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
                            {
                                key: 'new',
                                label: t('New'),
                                count: counts.new,
                            },
                        ]}
                        onChange={(view) => go({ view })}
                    />
                    {labels.length > 0 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant={label ? 'secondary' : 'ghost'}
                                    className="gap-2"
                                >
                                    <Tag className="size-4" />
                                    {label?.name ?? t('Label')}
                                    <ChevronDown className="size-4 opacity-60" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                align="start"
                                className="max-h-80 overflow-y-auto"
                            >
                                <DropdownMenuRadioGroup
                                    value={String(filters.label ?? '')}
                                    onValueChange={(v) =>
                                        go({ label: v ? Number(v) : null })
                                    }
                                >
                                    <DropdownMenuRadioItem value="">
                                        {t('Any label')}
                                    </DropdownMenuRadioItem>
                                    {labels.map((l) => (
                                        <DropdownMenuRadioItem
                                            key={l.id}
                                            value={String(l.id)}
                                        >
                                            {l.name}
                                        </DropdownMenuRadioItem>
                                    ))}
                                </DropdownMenuRadioGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>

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
                            className={`hidden border-b px-5 py-2.5 text-xs text-muted-foreground ${tracks}`}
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
            className={`relative px-4 py-3.5 transition-colors hover:bg-foreground/[0.025] lg:px-5 ${tracks}`}
        >
            <div className="flex min-w-0 items-center gap-3">
                <span className="relative">
                    <Avatar name={c.name} className="size-10 text-sm" />
                    {c.open && (
                        <span
                            title={t('Has an open chat')}
                            className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-ok ring-2 ring-card"
                        />
                    )}
                </span>
                <div className="min-w-0 flex-1">
                    <Link
                        href={`/customers/${c.id}`}
                        prefetch
                        className="block truncate font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    >
                        {c.name}
                    </Link>
                    <p className="truncate text-sm text-muted-foreground tabular-nums">
                        {c.company ?? contact}
                    </p>
                </div>
                <span className="shrink-0 self-start pt-0.5 text-xs text-muted-foreground tabular-nums lg:hidden">
                    {listTime(c.last_at)}
                </span>
            </div>
            <p className="truncate text-sm text-muted-foreground max-lg:mt-2 max-lg:pl-13">
                {c.preview}
            </p>
            <div className="flex min-w-0 items-center gap-2.5 max-lg:hidden">
                {lines.length === 1 ? (
                    <LineChip device={lines[0]} />
                ) : (
                    <span
                        className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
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
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 max-lg:mt-2 max-lg:pl-13 max-lg:empty:hidden">
                {c.ticket && (
                    <TicketNumber ticket={c.ticket} className="mr-1 text-xs" />
                )}
                {c.labels.slice(0, 3).map((l) => (
                    <span
                        key={l.id}
                        className="max-w-full truncate rounded-full bg-muted px-2 py-0.5 text-xs"
                    >
                        {l.name}
                    </span>
                ))}
            </div>
            <span className="text-right text-xs text-muted-foreground tabular-nums max-lg:hidden">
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
