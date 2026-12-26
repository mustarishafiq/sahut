import { Link, useForm } from '@inertiajs/react';
import {
    Building2,
    CalendarDays,
    Mail,
    MapPin,
    Pencil,
    Phone,
    Plus,
    UserRound,
    X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Fragment, useState } from 'react';
import { CopyId } from '@/components/chat/copy-id';
import { LineChip } from '@/components/chat/line';
import { TicketNumber } from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatPhone, hue, initials, listTime } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Device, RequesterInfo } from '@/types/chat';

type Fields = {
    name: string;
    department: string;
    role: string;
    location: string;
    note: string;
};

/**
 * Who is asking: details kept by phone number or email address (so they follow the person to every line),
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
    const form = useForm<Fields>({
        name: p?.name ?? '',
        department: p?.department ?? '',
        role: p?.role ?? '',
        location: p?.location ?? '',
        note: p?.note ?? '',
    });
    const name = p?.name || chatName;
    const open = requester.tickets.filter((t) => t.status !== 'resolved');

    const edit = () => {
        form.setDefaults({
            name: p?.name ?? '',
            department: p?.department ?? '',
            role: p?.role ?? '',
            location: p?.location ?? '',
            note: p?.note ?? '',
        });
        form.reset();
        form.clearErrors();
        setEditing(true);
    };

    const firstWrote = requester.first_seen
        ? new Date(requester.first_seen).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
          })
        : null;
    const facts: [LucideIcon, string, string | null | undefined][] = [
        [Building2, 'Department', p?.department],
        [UserRound, 'Role', p?.role],
        [MapPin, 'Location', p?.location],
    ];
    const known = facts.filter(([, , value]) => value);
    const subtitle = [p?.role, p?.department].filter(Boolean).join(' · ');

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
                {subtitle && (
                    <p className="mt-1 max-w-full text-xs text-muted-foreground">
                        {subtitle}
                    </p>
                )}
                {onClose && (
                    <Button
                        variant="ghost"
                        size="icon"
                        className="absolute top-3 right-3 size-8 text-muted-foreground"
                        onClick={onClose}
                        aria-label="Hide requester details"
                    >
                        <X />
                    </Button>
                )}
            </section>

            <Section
                title="Details"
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
                            Edit
                        </Button>
                    )
                }
            >
                {editing ? (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.put(
                                `/conversations/${conversationId}/requester`,
                                {
                                    preserveScroll: true,
                                    preserveState: true,
                                    only,
                                    onSuccess: () => setEditing(false),
                                },
                            );
                        }}
                        className="grid gap-3"
                    >
                        {(
                            [
                                ['name', 'Name', chatName],
                                ['department', 'Department', 'Finance'],
                                ['role', 'Role', 'Account executive'],
                                ['location', 'Location', 'HQ, level 3'],
                            ] as const
                        ).map(([key, label, placeholder]) => (
                            <label key={key} className="grid gap-1">
                                <span className="text-xs font-medium">
                                    {label}
                                </span>
                                <Input
                                    value={form.data[key]}
                                    onChange={(e) =>
                                        form.setData(key, e.target.value)
                                    }
                                    placeholder={placeholder}
                                    maxLength={120}
                                    className="h-8"
                                    autoFocus={key === 'name'}
                                />
                                <InputError message={form.errors[key]} />
                            </label>
                        ))}
                        <label className="grid gap-1">
                            <span className="text-xs font-medium">
                                Keep in mind
                            </span>
                            <textarea
                                value={form.data.note}
                                onChange={(e) =>
                                    form.setData('note', e.target.value)
                                }
                                rows={3}
                                maxLength={2000}
                                placeholder="Uses a Mac. Prefers a call after 2pm."
                                className="rounded-md border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/15 focus-visible:outline-none"
                            />
                            <InputError message={form.errors.note} />
                        </label>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setEditing(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={form.processing}
                            >
                                Save
                            </Button>
                        </div>
                    </form>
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
                                {requester.phone ? 'Phone' : 'Email'}
                            </dt>
                            <dd className="-ml-1.5 min-w-0">
                                <CopyId
                                    label={requester.phone ? 'Phone' : 'Email'}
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
                                    <dt className="sr-only">First wrote</dt>
                                    <dd className="text-muted-foreground">
                                        First wrote {firstWrote}
                                    </dd>
                                </>
                            )}
                        </dl>
                        {p?.note && (
                            <div className="mt-3 rounded-lg border border-lamp/35 bg-lamp/[0.08] px-3 py-2">
                                <p className="text-2xs font-medium text-muted-foreground">
                                    Keep in mind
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
                                Add department, role, location and a note to
                                keep in mind
                            </button>
                        )}
                        {p?.updated_by && (
                            <p className="mt-2.5 text-2xs text-muted-foreground">
                                Updated by {p.updated_by}
                                {p.updated_at && `, ${listTime(p.updated_at)}`}
                            </p>
                        )}
                    </>
                )}
            </Section>

            {labels && (
                <Section title="Labels">
                    <div className="-my-1 flex flex-wrap items-center gap-1.5">
                        {labels}
                    </div>
                </Section>
            )}

            <Section
                title="Tickets"
                action={
                    <span className="text-xs text-muted-foreground tabular-nums">
                        {open.length > 0 && `${open.length} in hand · `}
                        {requester.ticket_count} in all
                    </span>
                }
            >
                {requester.tickets.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                        No tickets yet.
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
                <Section title="Also writes to">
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
                                                    ? 'Done · '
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
