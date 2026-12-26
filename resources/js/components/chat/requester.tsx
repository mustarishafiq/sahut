import { Link } from '@inertiajs/react';
import {
    Building2,
    CalendarDays,
    Mail,
    MapPin,
    Pencil,
    Phone,
    Plus,
    X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Fragment, useState } from 'react';
import { CopyId } from '@/components/chat/copy-id';
import { LineChip } from '@/components/chat/line';
import { TicketNumber } from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import { Button } from '@/components/ui/button';
import { CustomerForm } from '@/components/customers/form';
import { formatPhone, hue, initials, listTime } from '@/lib/chat';
import { dateLocale, t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Device, RequesterInfo } from '@/types/chat';

/**
 * The customer: details kept by phone number or email address (so they follow the person to every line),
 * a note that stays with them, their tickets and their other chats.
 */
export function RequesterDetails({
    conversationId,
    chatName,
    requester,
    devices,
    types,
    only,
    labels,
    onClose,
}: {
    conversationId: number;
    chatName: string;
    requester: RequesterInfo;
    devices: Map<number, Device>;
    types: TicketTypes;
    only: string[];
    /** The chat's labels and a way to change them. */
    labels?: React.ReactNode;
    onClose?: () => void;
}) {
    const p = requester.profile;
    const [editing, setEditing] = useState(false);
    const name = p?.name || chatName;
    const open = requester.tickets.filter((t) => t.status !== 'resolved');

    const edit = () => setEditing(true);

    const firstWrote = requester.first_seen
        ? new Date(requester.first_seen).toLocaleDateString(dateLocale, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
          })
        : null;
    const facts: [LucideIcon, string, string | null | undefined][] = [
        [Building2, t('Company'), p?.company],
        [MapPin, t('Address'), p?.address],
    ];
    const known = facts.filter(([, , value]) => value);

    return (
        <div className="flex flex-col text-sm">
            <section className="relative flex flex-col items-center px-5 pt-6 pb-5 text-center">
                <span
                    data-who
                    style={{ '--who': hue(name) } as React.CSSProperties}
                    className="grid size-16 shrink-0 place-items-center rounded-full bg-(--who-soft) text-xl font-semibold text-(--who-ink)"
                >
                    {initials(name)}
                </span>
                <h2 className="mt-3 max-w-full text-base leading-tight font-semibold tracking-tight break-words">
                    {name}
                </h2>
                <Link
                    href={`/customers/${conversationId}`}
                    className="mt-1 rounded text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                    {t('Full history')}
                </Link>
                {onClose && (
                    <Button
                        variant="ghost"
                        size="icon"
                        className="absolute top-3 right-3 size-8 text-muted-foreground"
                        onClick={onClose}
                        aria-label={t('Hide customer details')}
                    >
                        <X />
                    </Button>
                )}
            </section>

            <Section
                title={t('Details')}
                action={
                    !editing &&
                    p && (
                        <Button
                            variant="ghost"
                            size="sm"
                            className="-my-1 -mr-2 h-7 gap-1 px-2 text-xs text-muted-foreground"
                            onClick={edit}
                        >
                            <Pencil className="size-3.5" />
                            {t('Edit')}
                        </Button>
                    )
                }
            >
                {editing ? (
                    <CustomerForm
                        conversationId={conversationId}
                        fallbackName={chatName}
                        profile={p}
                        only={only}
                        onDone={() => setEditing(false)}
                    />
                ) : (
                    <>
                        <dl className="grid grid-cols-[1.25rem_1fr] items-center gap-x-2.5 gap-y-2">
                            {requester.phone ? (
                                <Phone
                                    className="size-4 text-muted-foreground"
                                    aria-hidden
                                />
                            ) : (
                                <Mail
                                    className="size-4 text-muted-foreground"
                                    aria-hidden
                                />
                            )}
                            <dt className="sr-only">
                                {requester.phone ? t('Phone') : t('Email')}
                            </dt>
                            <dd className="-ml-1.5 min-w-0">
                                <CopyId
                                    label={
                                        requester.phone
                                            ? t('Phone')
                                            : t('Email')
                                    }
                                    bare
                                    value={
                                        requester.phone
                                            ? formatPhone(requester.phone)
                                            : (requester.email ?? '')
                                    }
                                    className="text-sm"
                                />
                            </dd>
                            {known.map(([Icon, label, value]) => (
                                <Fragment key={label}>
                                    <Icon
                                        className="size-4 text-muted-foreground"
                                        aria-hidden
                                    />
                                    <dt className="sr-only">{label}</dt>
                                    <dd className="min-w-0 break-words">
                                        {value}
                                    </dd>
                                </Fragment>
                            ))}
                            {firstWrote && (
                                <>
                                    <CalendarDays
                                        className="size-4 text-muted-foreground"
                                        aria-hidden
                                    />
                                    <dt className="sr-only">
                                        {t('First wrote')}
                                    </dt>
                                    <dd className="text-muted-foreground">
                                        {t('First wrote :firstwrote', {
                                            firstwrote: firstWrote,
                                        })}
                                    </dd>
                                </>
                            )}
                        </dl>
                        {p?.note && (
                            <div className="mt-3 rounded-lg border border-lamp/35 bg-lamp/[0.08] px-3 py-2">
                                <p className="text-2xs font-medium text-muted-foreground">
                                    {t('Keep in mind')}
                                </p>
                                <p className="mt-0.5 leading-relaxed whitespace-pre-wrap">
                                    {p.note}
                                </p>
                            </div>
                        )}
                        {!p && (
                            <button
                                type="button"
                                onClick={edit}
                                className="mt-3 flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-left text-xs text-muted-foreground transition-colors hover:border-foreground/25 hover:bg-foreground/[0.03] hover:text-foreground"
                            >
                                <Plus className="size-4 shrink-0" />
                                {t(
                                    'Add a company, an address and a note to keep in mind',
                                )}
                            </button>
                        )}
                        {p?.updated_by && (
                            <p className="mt-2.5 text-2xs text-muted-foreground">
                                {t('Updated by :updatedby', {
                                    updatedby: p.updated_by,
                                })}
                                {p.updated_at && `, ${listTime(p.updated_at)}`}
                            </p>
                        )}
                    </>
                )}
            </Section>

            {labels && (
                <Section title={t('Labels')}>
                    <div className="-my-1 flex flex-wrap items-center gap-1.5">
                        {labels}
                    </div>
                </Section>
            )}

            <Section
                title={t('Tickets')}
                action={
                    <span className="text-xs text-muted-foreground tabular-nums">
                        {open.length > 0 &&
                            `${t(':count in hand', { count: open.length })}, `}
                        {t(':count in all', { count: requester.ticket_count })}
                    </span>
                }
            >
                {requester.tickets.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                        {t('No tickets yet.')}
                    </p>
                ) : (
                    <ul className="-mx-2 grid grid-cols-1">
                        {requester.tickets.map((t) => (
                            <li key={t.id}>
                                <Link
                                    href={`/inbox/${t.conversation_id}`}
                                    preserveScroll
                                    className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-foreground/[0.05]"
                                >
                                    <TicketNumber
                                        ticket={t}
                                        className="mt-px shrink-0 text-xs"
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span
                                            className={cn(
                                                'block truncate',
                                                t.status === 'resolved' &&
                                                    'text-muted-foreground',
                                            )}
                                        >
                                            {t.subject}
                                        </span>
                                        <span className="block text-2xs text-muted-foreground">
                                            {t.type
                                                ? `${types[t.type]} · `
                                                : ''}
                                            {listTime(t.opened_at)}
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            {requester.chats.length > 0 && (
                <Section title={t('Also writes to')}>
                    <ul className="-mx-2 grid grid-cols-1">
                        {requester.chats.map((c) => {
                            const line = devices.get(c.device_id);

                            return (
                                <li key={c.id}>
                                    <Link
                                        href={`/inbox/${c.id}`}
                                        className="block rounded-md px-2 py-1.5 hover:bg-foreground/[0.05]"
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            {line && <LineChip device={line} />}
                                            <span className="text-2xs text-muted-foreground tabular-nums">
                                                {c.status === 'done'
                                                    ? `${t('Done')}, `
                                                    : ''}
                                                {listTime(c.last_at)}
                                            </span>
                                        </span>
                                        {c.preview && (
                                            <span className="mt-1 block truncate text-xs text-muted-foreground">
                                                {c.preview}
                                            </span>
                                        )}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </Section>
            )}
        </div>
    );
}

function Section({
    title,
    action,
    children,
}: {
    title: string;
    action?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <section className="border-t px-5 py-4">
            <div className="mb-2.5 flex min-h-5 items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-muted-foreground">
                    {title}
                </h3>
                {action}
            </div>
            {children}
        </section>
    );
}
