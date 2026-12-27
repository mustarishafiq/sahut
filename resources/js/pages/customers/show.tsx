import { Head, Link } from '@inertiajs/react';
import {
    Building2,
    ChevronLeft,
    CircleCheck,
    Mail,
    MapPin,
    MessageCircle,
    Pencil,
    Phone,
    StickyNote,
    Ticket as TicketIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { LabelChip } from '@/components/chat/labels';
import { CopyId } from '@/components/chat/copy-id';
import { LineChip } from '@/components/chat/line';
import { PriorityBadge } from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import { CustomerForm } from '@/components/customers/form';
import { CustomerBanner } from '@/components/customers/photo';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { clockTime, dayLabel, formatPhone, listTime } from '@/lib/chat';
import { dateLocale, t, tn } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
    ConversationRow,
    Device,
    Label,
    RequesterProfile,
    TicketChip,
} from '@/types/chat';

type Event = {
    key: string;
    at: string;
    conversation_id: number;
    by: string | null;
} & (
    | { kind: 'wrote'; device_id: number }
    | { kind: 'note'; body: string }
    | ({
          kind: 'opened' | 'resolved';
          subject: string;
          type: string | null;
      } & TicketChip)
);

type Props = {
    customer: {
        id: number;
        name: string;
        phone: string | null;
        email: string | null;
        profile: RequesterProfile | null;
        first_at: string;
        /** How many messages they have sent. */
        messages: number;
        labels: Label[];
    };
    chats: ConversationRow[];
    history: Event[];
    types: TicketTypes;
    devices: Pick<Device, 'id' | 'name' | 'color'>[];
};

/** One customer: who they are, where to talk to them, and everything that happened. */
export default function Customer(props: Props) {
    const { customer, chats, history, types } = props;
    const [editing, setEditing] = useState(false);
    const devices = new Map(props.devices.map((d) => [d.id, d]));
    const profile = customer.profile;
    const name = profile?.name || customer.name;
    const talk = chats.find((c) => c.status === 'open') ?? chats[0];
    const tickets = history.filter((e) => e.kind === 'opened');
    const days = history.reduce<{ day: string; events: Event[] }[]>(
        (all, event) => {
            const day = dayLabel(event.at);

            if (all.at(-1)?.day === day) {
                all.at(-1)!.events.push(event);
            } else {
                all.push({ day, events: [event] });
            }

            return all;
        },
        [],
    );

    return (
        <>
            <Head title={name} />

            <div className="mx-auto w-full max-w-[72rem] px-4 pt-4 pb-10 md:px-8 md:pt-6">
                <Link
                    href="/customers"
                    className="-ml-1.5 inline-flex h-10 items-center gap-1 rounded-lg pr-3 pl-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                    <ChevronLeft className="size-4" />
                    {t('Customers')}
                </Link>

                <header className="@container mt-2 overflow-hidden rounded-2xl border bg-card">
                    <CustomerBanner
                        wide
                        conversationId={customer.id}
                        name={name}
                        photo={profile?.photo ?? null}
                        only={['customer']}
                        action={
                            <Button
                                asChild
                                size="lg"
                                className="mt-3 h-12 w-full sm:w-auto @3xl:order-2 @3xl:mt-0 @3xl:h-10"
                            >
                                <Link href={`/inbox/${talk.id}`}>
                                    <MessageCircle className="size-4" />
                                    {t('Open the chat')}
                                </Link>
                            </Button>
                        }
                    >
                        <div className="min-w-0 text-center @3xl:flex-1 @3xl:text-left">
                            <h1 className="text-2xl leading-tight font-semibold tracking-tight break-words md:text-[1.75rem]">
                                {name}
                            </h1>
                            <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                                {t('Customer since :date', {
                                    date: new Date(
                                        customer.first_at,
                                    ).toLocaleDateString(dateLocale, {
                                        day: 'numeric',
                                        month: 'long',
                                        year: 'numeric',
                                    }),
                                })}
                            </p>
                        </div>
                    </CustomerBanner>
                </header>

                <div className="mt-5 grid items-start gap-6 md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-8">
                    <div className="grid grid-cols-1 gap-4">
                        <section className="rounded-2xl border bg-card p-5">
                            <div className="flex items-center justify-between gap-3">
                                <h2 className="font-semibold">
                                    {t('Details')}
                                </h2>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="-my-2 -mr-2 text-muted-foreground"
                                    onClick={() => setEditing(true)}
                                >
                                    <Pencil className="size-3.5" />
                                    {t('Edit')}
                                </Button>
                            </div>
                            <ul className="mt-3 space-y-3 text-[0.9375rem]">
                                {customer.phone && (
                                    <Detail icon={Phone}>
                                        <CopyId
                                            label={t('Phone')}
                                            bare
                                            value={formatPhone(customer.phone)}
                                            className="-ml-1.5 text-[0.9375rem]"
                                        />
                                    </Detail>
                                )}
                                {customer.email && (
                                    <Detail icon={Mail}>
                                        <CopyId
                                            label={t('Email')}
                                            bare
                                            value={customer.email}
                                            className="-ml-1.5 text-[0.9375rem]"
                                        />
                                    </Detail>
                                )}
                                {profile?.company && (
                                    <Detail icon={Building2}>
                                        {profile.company}
                                    </Detail>
                                )}
                                {profile?.address && (
                                    <Detail icon={MapPin}>
                                        {profile.address}
                                    </Detail>
                                )}
                            </ul>
                            {profile?.note && (
                                <div className="mt-4 rounded-xl bg-lamp/[0.12] px-3.5 py-3 text-[0.9375rem]">
                                    <p className="text-sm text-muted-foreground">
                                        {t('Keep in mind')}
                                    </p>
                                    <p className="mt-0.5 leading-relaxed whitespace-pre-wrap">
                                        {profile.note}
                                    </p>
                                </div>
                            )}
                            {customer.labels.length > 0 && (
                                <ul
                                    aria-label={t('Labels')}
                                    className="mt-4 flex flex-wrap gap-1.5"
                                >
                                    {customer.labels.map((l) => (
                                        <li key={l.id} className="flex min-w-0">
                                            <LabelChip
                                                label={l}
                                                className="text-sm"
                                            />
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <dl className="mt-5 grid grid-cols-3 gap-2 border-t pt-4">
                                {(
                                    [
                                        [customer.messages, t('Messages')],
                                        [chats.length, t('Chats')],
                                        [tickets.length, t('Tickets')],
                                    ] as const
                                ).map(([count, what]) => (
                                    <div
                                        key={what}
                                        className="flex flex-col-reverse"
                                    >
                                        <dt className="text-sm text-muted-foreground">
                                            {what}
                                        </dt>
                                        <dd className="text-lg font-semibold tabular-nums">
                                            {count}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </section>

                        <section className="rounded-2xl border bg-card pb-2">
                            <h2 className="px-5 pt-4 pb-2 font-semibold">
                                {t('Chats')}
                            </h2>
                            <ul className="px-2">
                                {chats.map((c) => {
                                    const line = devices.get(c.device_id);

                                    return (
                                        <li key={c.id}>
                                            <Link
                                                href={`/inbox/${c.id}`}
                                                className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                            >
                                                <span className="flex items-center justify-between gap-3">
                                                    {line && (
                                                        <LineChip
                                                            device={line}
                                                            className="text-[0.9375rem] text-foreground"
                                                        />
                                                    )}
                                                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                                                        {listTime(c.last_at)}
                                                    </span>
                                                </span>
                                                <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                                                    {c.status === 'done' &&
                                                        `${t('Done')}: `}
                                                    {c.preview}
                                                </span>
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    </div>

                    <section aria-label={t('History')} className="min-w-0">
                        <h2 className="font-semibold">{t('History')}</h2>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                            {tickets.length > 0
                                ? tn(
                                      tickets.length,
                                      ':count ticket, and the notes the team wrote',
                                      ':count tickets, and the notes the team wrote',
                                  )
                                : t('Tickets and team notes show up here.')}
                        </p>
                        {days.map(({ day, events }) => (
                            <div key={day} className="mt-6">
                                <h3 className="text-sm text-muted-foreground">
                                    {day}
                                </h3>
                                <ol className="mt-3">
                                    {events.map((e, i) => (
                                        <Happened
                                            key={e.key}
                                            event={e}
                                            types={types}
                                            line={
                                                e.kind === 'wrote'
                                                    ? devices.get(e.device_id)
                                                    : undefined
                                            }
                                            last={i === events.length - 1}
                                        />
                                    ))}
                                </ol>
                            </div>
                        ))}
                    </section>
                </div>
            </div>

            <Dialog open={editing} onOpenChange={setEditing}>
                <DialogContent>
                    <DialogTitle>{t('Customer details')}</DialogTitle>
                    <DialogDescription>
                        {t('The same on every line they write to.')}
                    </DialogDescription>
                    {editing && (
                        <CustomerForm
                            conversationId={customer.id}
                            fallbackName={customer.name}
                            profile={profile}
                            onDone={() => setEditing(false)}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}

function Detail({
    icon: Icon,
    children,
}: {
    icon: LucideIcon;
    children: React.ReactNode;
}) {
    return (
        <li className="flex items-start gap-3">
            <Icon
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
            <span className="min-w-0 flex-1 break-words">{children}</span>
        </li>
    );
}

const marks = {
    wrote: { icon: MessageCircle, className: 'bg-muted text-foreground' },
    opened: { icon: TicketIcon, className: 'bg-muted text-foreground' },
    resolved: { icon: CircleCheck, className: 'bg-primary/12 text-primary' },
    note: { icon: StickyNote, className: 'bg-lamp/20 text-foreground' },
} as const;

/** One thing that happened, tied to the next by a thin line. */
function Happened({
    event: e,
    types,
    line,
    last,
}: {
    event: Event;
    types: TicketTypes;
    line?: Pick<Device, 'name' | 'color'>;
    last: boolean;
}) {
    const { icon: Icon, className } = marks[e.kind];

    return (
        <li className="relative flex gap-3.5 pb-5">
            {!last && (
                <span
                    aria-hidden
                    className="absolute top-9 bottom-0 left-[1.0625rem] w-px bg-border"
                />
            )}
            <span
                className={cn(
                    'grid size-[2.125rem] shrink-0 place-items-center rounded-full',
                    className,
                )}
            >
                <Icon className="size-4" strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1 pt-1.5 text-[0.9375rem]">
                <p className="flex flex-wrap items-baseline gap-x-2">
                    <span>
                        {e.kind === 'wrote' &&
                            t('First wrote to :line', {
                                line: line?.name ?? t('a removed line'),
                            })}
                        {e.kind === 'note' &&
                            t(':name wrote a note', {
                                name: e.by ?? t('Someone'),
                            })}
                        {e.kind === 'opened' &&
                            (e.by
                                ? t(':name opened ticket #:id', {
                                      name: e.by,
                                      id: e.id,
                                  })
                                : t('Ticket #:id opened by itself', {
                                      id: e.id,
                                  }))}
                        {e.kind === 'resolved' &&
                            (e.by
                                ? t(':name resolved ticket #:id', {
                                      name: e.by,
                                      id: e.id,
                                  })
                                : t('Ticket #:id resolved', { id: e.id }))}
                    </span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                        {clockTime(e.at)}
                    </span>
                </p>
                {(e.kind === 'opened' || e.kind === 'note') && (
                    <Link
                        href={`/inbox/${e.conversation_id}`}
                        className="mt-2 block rounded-xl border bg-card px-4 py-3 transition-colors hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        {e.kind === 'note' ? (
                            <span className="whitespace-pre-wrap">
                                {e.body}
                            </span>
                        ) : (
                            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <span className="font-medium">{e.subject}</span>
                                {e.type && (
                                    <span className="text-sm text-muted-foreground">
                                        {types[e.type]}
                                    </span>
                                )}
                                {['urgent', 'high'].includes(e.priority) && (
                                    <PriorityBadge priority={e.priority} />
                                )}
                            </span>
                        )}
                    </Link>
                )}
            </div>
        </li>
    );
}
