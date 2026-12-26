import {
    Head,
    Link,
    router,
    useForm,
    usePage,
    usePoll,
} from '@inertiajs/react';
import {
    ArrowLeft,
    Check,
    CheckCheck,
    Ellipsis,
    ChevronDown,
    ChevronRight,
    Clock3,
    FileText,
    Hash,
    Lock,
    PanelRight,
    Reply,
    Paperclip,
    Plus,
    RadioTower,
    RotateCcw,
    Search,
    SendHorizontal,
    Tag,
    Trash2,
    TriangleAlert,
    Users,
    X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
    ReplyBlocked,
    ReplyRecipients,
    useWindowClosed,
} from '@/components/chat/channel';
import { asEmails, EmailCard, Linkified } from '@/components/chat/email';
import type { EmailItem } from '@/components/chat/email';
import { AssignButton } from '@/components/chat/assign';
import { LabelChip } from '@/components/chat/labels';
import { Lightbox, openPicture } from '@/components/chat/lightbox';
import {
    asBubble,
    dropReply,
    queueReply,
    quoteMessage,
    quoteOf,
    resendReply,
    useOutbox,
    useQuote,
} from '@/components/chat/outbox';
import { LineChip, LineDot } from '@/components/chat/line';
import { Reactions } from '@/components/chat/reactions';
import {
    MicButton,
    RecordingBar,
    useVoiceRecorder,
} from '@/components/chat/voice';
import { RequesterDetails } from '@/components/chat/requester';
import { OpenTicket, TicketBar, TicketMark } from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import {
    clockTime,
    dayLabel,
    fileSize,
    formatPhone,
    hue,
    initials,
    listTime,
} from '@/lib/chat';
import { useStayAtBottom } from '@/hooks/use-stay-at-bottom';
import { cn } from '@/lib/utils';
import type {
    ActiveConversation,
    Bubble,
    ConversationRow,
    Device,
    Label,
    Note,
    Person,
} from '@/types/chat';
import { t, tn } from '@/lib/i18n';

type View = 'open' | 'mine' | 'mentions' | 'done' | 'all';

type Props = {
    devices: Device[];
    conversations: ConversationRow[];
    counts: { open: number; mine: number; unread: number; mentions: number };
    filters: {
        view: View;
        line: number | null;
        label: number | null;
        q: string;
    };
    labels: Label[];
    ticketTypes: TicketTypes;
    users: Person[];
    active: ActiveConversation | null;
};

const LIVE = [
    'conversations',
    'counts',
    'active',
    'unreadTotal',
    'devices',
    'linesDown',
    'menuLines',
    'labels',
];

// One feel for everything that moves here: quick, settles without wobble.
const spring = {
    type: 'spring',
    stiffness: 520,
    damping: 38,
    mass: 0.8,
} as const;

function query(filters: Props['filters']): string {
    const p = new URLSearchParams();

    if (filters.view !== 'open') {
        p.set('view', filters.view);
    }

    if (filters.line) {
        p.set('line', String(filters.line));
    }

    if (filters.label) {
        p.set('label', String(filters.label));
    }

    if (filters.q) {
        p.set('q', filters.q);
    }

    const s = p.toString();

    return s ? `?${s}` : '';
}

export default function Inbox(props: Props) {
    const {
        devices,
        conversations,
        counts,
        filters,
        users,
        active,
        labels,
        ticketTypes,
    } = props;
    const byId = useMemo(
        () => new Map(devices.map((d) => [d.id, d])),
        [devices],
    );

    // New messages arrive through the gateway's webhook; look for them every few seconds.
    usePoll(4000, { only: LIVE });

    const go = (next: Partial<Props['filters']>) =>
        router.get(
            `/inbox${active ? `/${active.id}` : ''}${query({ ...filters, ...next })}`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const activeDevice = active ? byId.get(active.device_id) : undefined;

    return (
        <>
            <Head title={active ? active.name : t('Inbox')} />
            <div className="pane flex min-h-0 flex-1">
                <aside
                    className={cn(
                        'flex w-full min-w-0 flex-col md:w-[19rem] md:shrink-0 md:border-r lg:w-[21.5rem]',
                        active && 'hidden md:flex',
                    )}
                >
                    <ListHeader
                        filters={filters}
                        counts={counts}
                        devices={devices}
                        labels={labels}
                        onChange={go}
                    />
                    <LinesDown />
                    <ConversationList
                        conversations={conversations}
                        byId={byId}
                        activeId={active?.id ?? null}
                        filters={filters}
                        hasDevices={devices.length > 0}
                    />
                </aside>

                <section
                    className={cn(
                        // overflow-hidden: the thread slides in from the
                        // right; unclipped, main shows a horizontal
                        // scrollbar for a moment and the composer jumps.
                        'min-w-0 flex-1 flex-col overflow-hidden',
                        active ? 'flex' : 'hidden md:flex',
                    )}
                >
                    {active && activeDevice ? (
                        <Thread
                            key={active.id}
                            conversation={active}
                            device={activeDevice}
                            users={users}
                            labels={labels}
                            ticketTypes={ticketTypes}
                            devices={byId}
                            backHref={`/inbox${query(filters)}`}
                        />
                    ) : (
                        <NothingOpen
                            hasDevices={devices.length > 0}
                            unread={counts.unread}
                        />
                    )}
                </section>
            </div>
        </>
    );
}

function ListHeader({
    filters,
    counts,
    devices,
    labels,
    onChange,
}: {
    filters: Props['filters'];
    counts: Props['counts'];
    devices: Device[];
    labels: Label[];
    onChange: (next: Partial<Props['filters']>) => void;
}) {
    const [q, setQ] = useState(filters.q);
    const first = useRef(true);

    useEffect(() => {
        if (first.current) {
            first.current = false;

            return;
        }

        const t = setTimeout(() => onChange({ q }), 300);

        return () => clearTimeout(t);
        // Only the typed text triggers a search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    const views: {
        key: View;
        label: string;
        count?: number;
        alert?: boolean;
    }[] = [
        { key: 'open', label: t('Open'), count: counts.open },
        { key: 'mine', label: t('Mine'), count: counts.mine },
        // Unseen mentions: lit like unread counts, since someone is waiting on you.
        {
            key: 'mentions',
            label: t('Mentions'),
            count: counts.mentions,
            alert: true,
        },
        { key: 'done', label: t('Done') },
        { key: 'all', label: t('All') },
    ];

    const line = devices.find((d) => d.id === filters.line);
    const label = labels.find((l) => l.id === filters.label);

    return (
        <div className="px-4 pt-4 pb-2.5">
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-xl font-semibold tracking-tight">
                    {t('Inbox')}
                </h1>
                <div className="-mr-2 flex min-w-0 items-center">
                    {labels.length > 0 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="min-w-0 gap-1.5 text-muted-foreground"
                                >
                                    {label ? (
                                        <LabelChip label={label} />
                                    ) : (
                                        <>
                                            <Tag />
                                            {t('Labels')}
                                        </>
                                    )}
                                    <ChevronDown className="opacity-60" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                align="end"
                                className="min-w-52"
                            >
                                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                    {t('Show conversations labelled')}
                                </DropdownMenuLabel>
                                <DropdownMenuRadioGroup
                                    value={String(filters.label ?? '')}
                                    onValueChange={(v) =>
                                        onChange({
                                            label: v ? Number(v) : null,
                                        })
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
                                            <LabelChip label={l} />
                                        </DropdownMenuRadioItem>
                                    ))}
                                </DropdownMenuRadioGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {devices.length > 1 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="min-w-0 gap-1.5 text-muted-foreground"
                                >
                                    {line ? (
                                        <LineDot color={line.color} />
                                    ) : (
                                        <RadioTower />
                                    )}
                                    <span className="max-w-32 truncate">
                                        {line ? line.name : t('All lines')}
                                    </span>
                                    <ChevronDown className="opacity-60" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                align="end"
                                className="min-w-56"
                            >
                                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                    {t('Show conversations from')}
                                </DropdownMenuLabel>
                                <DropdownMenuRadioGroup
                                    value={String(filters.line ?? '')}
                                    onValueChange={(v) =>
                                        onChange({ line: v ? Number(v) : null })
                                    }
                                >
                                    <DropdownMenuRadioItem value="">
                                        {t('All lines')}
                                    </DropdownMenuRadioItem>
                                    {devices.map((d) => (
                                        <DropdownMenuRadioItem
                                            key={d.id}
                                            value={String(d.id)}
                                        >
                                            <LineDot color={d.color} />
                                            <span className="truncate">
                                                {d.name}
                                            </span>
                                        </DropdownMenuRadioItem>
                                    ))}
                                </DropdownMenuRadioGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>

            <label className="relative mt-3 block">
                <span className="sr-only">{t('Search conversations')}</span>
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t('Search name, number or email')}
                    className="h-10 w-full rounded-[0.625rem] border border-input bg-card pr-3 pl-9 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/15 focus-visible:outline-none"
                />
            </label>

            <Segmented
                id="inbox-view"
                label={t('View')}
                className="mt-3"
                value={filters.view}
                options={views}
                onChange={(view) => onChange({ view })}
            />
        </div>
    );
}

/** Where a conversation's last message falls: the list is cut into Today, Yesterday and Earlier. */
function when(iso: string | null): string {
    const label = iso ? dayLabel(iso) : '';

    return label === 'Today' || label === 'Yesterday' ? label : t('Earlier');
}

function ConversationList({
    conversations,
    byId,
    activeId,
    filters,
    hasDevices,
}: {
    conversations: ConversationRow[];
    byId: Map<number, Device>;
    activeId: number | null;
    filters: Props['filters'];
    hasDevices: boolean;
}) {
    if (conversations.length === 0) {
        return (
            <div className="grid flex-1 place-items-center px-8 text-center">
                <div>
                    <p className="font-medium">
                        {filters.q
                            ? t('No conversations match “:q”.', {
                                  q: filters.q,
                              })
                            : filters.label
                              ? t('No conversations with this label here.')
                              : filters.view === 'mentions'
                                ? t('Nobody has mentioned you in a note.')
                                : filters.view === 'mine'
                                  ? t('No conversations are assigned to you.')
                                  : filters.view === 'done'
                                    ? t('No conversations are done yet.')
                                    : t('No open conversations.')}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {hasDevices
                            ? t(
                                  'New messages show up here as soon as they arrive.',
                              )
                            : t(
                                  'Add a WhatsApp number or a mailbox in Settings to start receiving messages.',
                              )}
                    </p>
                </div>
            </div>
        );
    }

    const items: ({ heading: string } | ConversationRow)[] = [];
    let last = '';

    for (const c of conversations) {
        const w = when(c.last_at);

        if (w !== last) {
            items.push({ heading: w });
            last = w;
        }

        items.push(c);
    }

    return (
        <ul className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 pb-2">
            <AnimatePresence initial={false}>
                {items.map((item) => {
                    if ('heading' in item) {
                        return (
                            <li
                                key={`h-${item.heading}`}
                                className="sticky top-0 z-[1] bg-card px-2.5 pt-2.5 pb-1 text-xs text-muted-foreground"
                            >
                                {item.heading}
                            </li>
                        );
                    }

                    const c = item;
                    const device = byId.get(c.device_id);
                    const selected = c.id === activeId;
                    const unread = c.unread > 0;

                    return (
                        <motion.li
                            key={c.id}
                            layout="position"
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{
                                opacity: 0,
                                height: 0,
                                transition: { duration: 0.18 },
                            }}
                            transition={spring}
                        >
                            <Link
                                href={`/inbox/${c.id}${query(filters)}`}
                                preserveState
                                preserveScroll
                                aria-current={selected ? 'page' : undefined}
                                title={
                                    device
                                        ? t(':name, on :line', {
                                              name: c.name,
                                              line: device.name,
                                          })
                                        : c.name
                                }
                                className={cn(
                                    'flex items-start gap-3 rounded-[0.625rem] px-2.5 py-2.5 transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                    selected && 'bg-accent hover:bg-accent',
                                )}
                            >
                                <Avatar name={c.name} group={c.is_group} />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-baseline gap-2">
                                        <span
                                            className={cn(
                                                'truncate text-[0.9375rem]',
                                                unread
                                                    ? 'font-semibold'
                                                    : 'font-medium',
                                            )}
                                        >
                                            {c.name}
                                        </span>
                                        <span
                                            className={cn(
                                                'ml-auto shrink-0 text-xs tabular-nums',
                                                unread
                                                    ? 'text-primary'
                                                    : 'text-muted-foreground',
                                            )}
                                        >
                                            {/* Under the Yesterday heading, the hour says more than "Yesterday" again. */}
                                            {c.last_at &&
                                            when(c.last_at) === 'Yesterday'
                                                ? clockTime(c.last_at)
                                                : listTime(c.last_at)}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center gap-2">
                                        <p
                                            className={cn(
                                                'line-clamp-1 flex-1 text-sm',
                                                unread
                                                    ? 'text-foreground'
                                                    : 'text-muted-foreground',
                                            )}
                                        >
                                            {c.preview_from_me && (
                                                <span className="text-muted-foreground">
                                                    {t('You:')}{' '}
                                                </span>
                                            )}
                                            {c.subject && (
                                                <span className="font-medium">
                                                    {c.subject} ·{' '}
                                                </span>
                                            )}
                                            {c.preview}
                                        </p>
                                        {c.status === 'done' && (
                                            <Check
                                                className="size-3.5 shrink-0 text-muted-foreground"
                                                aria-label={t('Done')}
                                            />
                                        )}
                                        {c.assignee && (
                                            <span
                                                title={t('Assigned to :name', {
                                                    name: c.assignee.name,
                                                })}
                                                className="grid size-5 shrink-0 place-items-center rounded-full bg-foreground/[0.08] text-[0.5625rem] font-semibold text-muted-foreground"
                                            >
                                                {initials(c.assignee.name)}
                                            </span>
                                        )}
                                        {unread && (
                                            <motion.span
                                                key={c.unread}
                                                initial={{
                                                    scale: 0.4,
                                                    opacity: 0,
                                                }}
                                                animate={{
                                                    scale: 1,
                                                    opacity: 1,
                                                }}
                                                transition={{
                                                    type: 'spring',
                                                    stiffness: 700,
                                                    damping: 22,
                                                }}
                                                className="min-w-5 shrink-0 rounded-full bg-primary px-1.5 text-center text-xs leading-5 font-semibold text-primary-foreground tabular-nums"
                                            >
                                                {c.unread}
                                            </motion.span>
                                        )}
                                    </div>
                                    <div className="mt-1 flex min-w-0 items-center gap-2 overflow-hidden">
                                        {device && (
                                            <LineChip
                                                device={device}
                                                className="max-w-[50%] shrink-0"
                                            />
                                        )}
                                        {c.ticket && (
                                            <TicketMark ticket={c.ticket} />
                                        )}
                                        {c.labels.slice(0, 1).map((l) => (
                                            <LabelChip key={l.id} label={l} />
                                        ))}
                                        {c.labels.length > 1 && (
                                            <span className="text-2xs text-muted-foreground">
                                                +{c.labels.length - 1}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        </motion.li>
                    );
                })}
            </AnimatePresence>
        </ul>
    );
}

/** A person or group, in their own colour; groups carry a small people badge. */
function Avatar({
    name,
    group,
    className,
}: {
    name: string;
    group?: boolean;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            data-who
            style={{ '--who': hue(name) } as React.CSSProperties}
            className={cn(
                'relative grid size-10 shrink-0 place-items-center rounded-full bg-(--who-soft) text-xs font-semibold text-(--who-ink)',
                className,
            )}
        >
            {initials(name)}
            {group && (
                <span className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full bg-card text-muted-foreground ring-2 ring-card">
                    <Users className="size-2.5" />
                </span>
            )}
        </span>
    );
}

function NothingOpen({
    hasDevices,
    unread,
}: {
    hasDevices: boolean;
    unread: number;
}) {
    return (
        <div className="grid flex-1 place-items-center px-8 text-center">
            <div className="max-w-sm">
                {hasDevices ? (
                    <>
                        <p className="text-lg font-semibold">
                            {unread > 0
                                ? tn(
                                      unread,
                                      ':count unread message',
                                      ':count unread messages',
                                  )
                                : t('All messages read')}
                        </p>
                        <p className="mt-1.5 text-sm text-muted-foreground">
                            {t(
                                'Pick a conversation on the left to read and reply. Replies go out from the number that received the message.',
                            )}
                        </p>
                    </>
                ) : (
                    <>
                        <p className="text-lg font-semibold">
                            {t('No numbers linked yet')}
                        </p>
                        <p className="mt-1.5 text-sm text-muted-foreground">
                            {t(
                                'Add a WhatsApp number or a mailbox in Settings. Messages to that number will show up here.',
                            )}
                        </p>
                        <Button asChild className="mt-6">
                            <Link href="/settings/lines">
                                <RadioTower />
                                {t('Set up lines')}
                            </Link>
                        </Button>
                    </>
                )}
            </div>
        </div>
    );
}

function Thread({
    conversation,
    device,
    users,
    labels,
    ticketTypes,
    devices,
    backHref,
}: {
    conversation: ActiveConversation;
    device: Device;
    users: Person[];
    labels: Label[];
    ticketTypes: TicketTypes;
    devices: Map<number, Device>;
    backHref: string;
}) {
    const me = usePage().props.auth.user;
    // The requester panel: beside the chat on wide screens (remembered), a sheet on others.
    const [panel, setPanel] = useState(
        () => localStorage.getItem('requester-panel') !== 'off',
    );
    const [sheet, setSheet] = useState(false);
    const togglePanel = () => {
        if (window.matchMedia('(min-width: 80rem)').matches) {
            localStorage.setItem('requester-panel', panel ? 'off' : 'on');
            setPanel(!panel);
        } else {
            setSheet(true);
        }
    };
    const details = (onClose?: () => void) =>
        conversation.requester && (
            <RequesterDetails
                onClose={onClose}
                key={`${conversation.id}-${conversation.requester.profile?.updated_at}`}
                conversationId={conversation.id}
                chatName={conversation.name}
                requester={conversation.requester}
                devices={devices}
                types={ticketTypes}
                only={LIVE}
                labels={
                    <>
                        {conversation.labels.map((l) => (
                            <LabelChip key={l.id} label={l} />
                        ))}
                        <LabelPicker
                            conversation={conversation}
                            labels={labels}
                        />
                    </>
                }
            />
        );
    // Replies on their way out show at once, with a clock, until the server has them.
    const outbox = useOutbox(conversation.id);
    const lastId = `${conversation.messages.at(-1)?.id}-${conversation.notes.length}-${outbox.length}`;

    const {
        scroller,
        atBottom: nearBottom,
        onScroll,
    } = useStayAtBottom(lastId);

    const update = (data: {
        status?: string;
        assigned_user_id?: number | null;
    }) =>
        router.patch(`/conversations/${conversation.id}`, data, {
            preserveScroll: true,
            preserveState: true,
            only: LIVE,
        });

    // Messages and notes in one timeline, by when they happened.
    const byEmail = device.channel === 'email';
    const groups = useMemo(() => {
        const messages = [
            ...conversation.messages,
            ...outbox.map((r) => asBubble(r, me.name)),
        ];

        return groupByDay<FeedItem>(
            [
                ...(byEmail
                    ? asEmails(messages).map((e) => ({
                          kind: 'email' as const,
                          e,
                          at: e.m.at,
                      }))
                    : messages.map((m) => ({
                          kind: 'msg' as const,
                          m,
                          at: m.at,
                      }))),
                ...conversation.notes.map((n) => ({
                    kind: 'note' as const,
                    n,
                    at: n.at,
                })),
            ].sort(
                (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
            ),
        );
    }, [conversation.messages, conversation.notes, outbox, me.name, byEmail]);

    return (
        <motion.div
            data-line={device.color}
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="flex min-h-0 flex-1"
        >
            <Lightbox
                messages={conversation.messages}
                chatName={conversation.name}
            />
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="@container shrink-0 border-b px-3 py-2.5 lg:px-5">
                    <div className="flex min-h-12 items-center gap-2.5">
                        <Button
                            asChild
                            variant="ghost"
                            size="icon"
                            className="-ml-1 md:hidden"
                        >
                            <Link
                                href={backHref}
                                aria-label={t('Back to list')}
                            >
                                <ArrowLeft />
                            </Link>
                        </Button>
                        <Avatar
                            name={conversation.name}
                            group={conversation.is_group}
                            className="hidden @md:grid"
                        />
                        <div className="relative min-w-0 flex-1">
                            {/* Where there is no room for the button, the name opens the details. */}
                            {conversation.requester && (
                                <button
                                    type="button"
                                    onClick={togglePanel}
                                    aria-label={t('Details of :name', {
                                        name: conversation.name,
                                    })}
                                    className="absolute -inset-1.5 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @lg:hidden"
                                />
                            )}
                            <h2 className="truncate leading-tight font-semibold">
                                {conversation.name}
                            </h2>
                            <div className="mt-1 flex min-w-0 items-center gap-2 overflow-hidden text-xs text-muted-foreground">
                                <LineChip device={device} />
                                <span
                                    className={cn(
                                        'hidden truncate tabular-nums @xs:inline',
                                        // The open panel shows the phone already.
                                        panel &&
                                            conversation.requester &&
                                            'xl:hidden',
                                    )}
                                >
                                    {conversation.is_group
                                        ? t('Group')
                                        : conversation.phone &&
                                            conversation.name !==
                                                `+${conversation.phone}`
                                          ? formatPhone(conversation.phone)
                                          : (conversation.subject ??
                                            conversation.email)}
                                </span>
                                <span className="hidden min-w-0 gap-1 overflow-hidden @2xl:flex">
                                    {conversation.labels.map((l) => (
                                        <LabelChip key={l.id} label={l} />
                                    ))}
                                </span>
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                            {conversation.ticket?.status !== 'open' &&
                                conversation.ticket?.status !== 'waiting' && (
                                    <OpenTicket
                                        conversationId={conversation.id}
                                        suggestion={
                                            conversation.messages
                                                .findLast(
                                                    (m) => !m.from_me && m.body,
                                                )
                                                ?.body?.split('\n')[0] ?? ''
                                        }
                                        types={ticketTypes}
                                        only={LIVE}
                                    />
                                )}
                            <span
                                className={
                                    conversation.requester
                                        ? 'hidden @lg:inline'
                                        : undefined
                                }
                            >
                                <LabelPicker
                                    conversation={conversation}
                                    labels={labels}
                                />
                            </span>
                            {conversation.requester && (
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className={cn(
                                                'hidden size-9 text-muted-foreground @lg:inline-flex',
                                                panel &&
                                                    'xl:bg-foreground/[0.07] xl:text-foreground',
                                            )}
                                            onClick={togglePanel}
                                            aria-label={t('Customer details')}
                                            aria-pressed={panel}
                                        >
                                            <PanelRight />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        {t('Customer details')}
                                    </TooltipContent>
                                </Tooltip>
                            )}
                            <DropdownMenu>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="size-9 text-muted-foreground"
                                                aria-label={t('More')}
                                            >
                                                <Ellipsis />
                                            </Button>
                                        </DropdownMenuTrigger>
                                    </TooltipTrigger>
                                    <TooltipContent>{t('More')}</TooltipContent>
                                </Tooltip>
                                <DropdownMenuContent
                                    align="end"
                                    className="min-w-60"
                                >
                                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                        {t('IDs for automations')}
                                    </DropdownMenuLabel>
                                    {(
                                        [
                                            [
                                                t('Conversation ID'),
                                                conversation.id,
                                            ],
                                            [t('Line ID'), device.id],
                                            ...(conversation.group_id
                                                ? [
                                                      [
                                                          t('Group ID'),
                                                          conversation.group_id,
                                                      ] as const,
                                                  ]
                                                : []),
                                        ] as const
                                    ).map(([label, id]) => (
                                        <DropdownMenuItem
                                            key={label}
                                            onSelect={() =>
                                                void navigator.clipboard
                                                    .writeText(String(id))
                                                    .then(() =>
                                                        toast.success(
                                                            t(':label copied', {
                                                                label,
                                                            }),
                                                        ),
                                                    )
                                            }
                                        >
                                            <Hash />
                                            <span className="flex-1">
                                                {label}
                                            </span>
                                            <span className="max-w-24 truncate font-mono text-2xs text-muted-foreground tabular-nums">
                                                {id}
                                            </span>
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                            <AssignButton
                                assignee={conversation.assignee}
                                users={users}
                                meId={me.id}
                                onAssign={(id) =>
                                    update({ assigned_user_id: id })
                                }
                            />
                            {conversation.status === 'open' ? (
                                <Button
                                    size="sm"
                                    className="max-lg:h-10"
                                    onClick={() => update({ status: 'done' })}
                                >
                                    <Check />
                                    <span className="sr-only @xs:not-sr-only">
                                        {t('Done')}
                                    </span>
                                </Button>
                            ) : (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="max-lg:h-10"
                                    onClick={() => update({ status: 'open' })}
                                >
                                    <RotateCcw />
                                    <span className="sr-only @xs:not-sr-only">
                                        {t('Reopen')}
                                    </span>
                                </Button>
                            )}
                        </div>
                    </div>
                </header>

                {conversation.ticket && (
                    <TicketBar
                        key={conversation.ticket.id}
                        ticket={conversation.ticket}
                        types={ticketTypes}
                        only={LIVE}
                    />
                )}

                <div
                    ref={scroller}
                    onScroll={onScroll}
                    className={cn(
                        'min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-4 lg:px-6',
                        byEmail && 'bg-background',
                    )}
                >
                    <div className="mx-auto max-w-3xl">
                        {conversation.messages.length === 0 &&
                            conversation.notes.length === 0 && (
                                <p className="py-16 text-center text-sm text-muted-foreground">
                                    {t('No messages in this conversation yet.')}
                                </p>
                            )}
                        {groups.map(([day, items]) => (
                            <section
                                key={day}
                                aria-label={dayLabel(items[0].at)}
                            >
                                <div className="my-4 text-center text-xs text-muted-foreground">
                                    {dayLabel(items[0].at)}
                                </div>
                                <ol className="space-y-0.5">
                                    <AnimatePresence initial={false}>
                                        {items.map((item, i) => {
                                            if (item.kind === 'note') {
                                                return (
                                                    <NoteCard
                                                        key={`n${item.n.id}`}
                                                        n={item.n}
                                                        users={users}
                                                    />
                                                );
                                            }

                                            if (item.kind === 'email') {
                                                return (
                                                    <motion.li
                                                        key={item.e.m.id}
                                                        layout="position"
                                                        initial={{
                                                            opacity: 0,
                                                            y: 12,
                                                        }}
                                                        animate={{
                                                            opacity: 1,
                                                            y: 0,
                                                        }}
                                                        transition={spring}
                                                    >
                                                        <EmailCard
                                                            item={item.e}
                                                            pictures
                                                        />
                                                    </motion.li>
                                                );
                                            }

                                            const prev = items[i - 1];

                                            return (
                                                <MessageBubble
                                                    key={item.m.id}
                                                    m={item.m}
                                                    conversationId={
                                                        conversation.id
                                                    }
                                                    group={
                                                        conversation.is_group
                                                    }
                                                    joined={
                                                        prev?.kind === 'msg' &&
                                                        prev.m.from_me ===
                                                            item.m.from_me &&
                                                        prev.m.sender ===
                                                            item.m.sender
                                                    }
                                                />
                                            );
                                        })}
                                    </AnimatePresence>
                                </ol>
                            </section>
                        ))}
                    </div>
                </div>

                <Composer
                    conversation={conversation}
                    device={device}
                    users={users}
                    onSent={() => (nearBottom.current = true)}
                />
            </div>

            {conversation.requester && panel && (
                <aside
                    aria-label={t('Customer')}
                    className="hidden w-72 shrink-0 overflow-x-hidden overflow-y-auto border-l bg-card xl:block"
                >
                    {details(togglePanel)}
                </aside>
            )}
            {conversation.requester && (
                <Sheet open={sheet} onOpenChange={setSheet}>
                    <SheetContent className="overflow-y-auto p-0 xl:hidden">
                        <SheetTitle className="sr-only">
                            {t('Customer')}
                        </SheetTitle>
                        {details()}
                    </SheetContent>
                </Sheet>
            )}
        </motion.div>
    );
}

type FeedItem =
    | { kind: 'msg'; m: Bubble; at: string }
    | { kind: 'email'; e: EmailItem; at: string }
    | { kind: 'note'; n: Note; at: string };

function groupByDay<T extends { at: string }>(items: T[]): [string, T[]][] {
    const groups = new Map<string, T[]>();

    for (const item of items) {
        const key = new Date(item.at).toDateString();
        groups.set(key, [...(groups.get(key) ?? []), item]);
    }

    return [...groups.entries()];
}

/** A staff-only note in the timeline: never sent, set apart in the lamp colour. */
function NoteCard({ n, users }: { n: Note; users: Person[] }) {
    const remove = () => {
        if (window.confirm(t("Delete this note? This can't be undone."))) {
            router.delete(`/notes/${n.id}`, {
                preserveScroll: true,
                preserveState: true,
                only: LIVE,
            });
        }
    };

    return (
        <motion.li
            layout="position"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={spring}
            className="flex justify-center pt-2.5"
        >
            <div className="group w-full max-w-[36rem] rounded-xl border border-lamp/35 bg-lamp/[0.08] px-3.5 py-2.5">
                <p className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
                    <Lock className="size-3 text-lamp" />
                    {t('Note by :name', {
                        name: n.author?.name ?? t('a removed user'),
                    })}
                    <span className="tabular-nums">{clockTime(n.at)}</span>
                    {n.mine && (
                        <button
                            type="button"
                            onClick={remove}
                            className="ml-auto rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            aria-label={t('Delete note')}
                        >
                            <Trash2 className="size-3.5" />
                        </button>
                    )}
                </p>
                <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap">
                    <Mentioned text={n.body} users={users} />
                </p>
            </div>
        </motion.li>
    );
}

/** A note's text with each @mention of a staff member set in bold. */
function Mentioned({ text, users }: { text: string; users: Person[] }) {
    const names = users
        .map((u) => u.name)
        .sort((a, b) => b.length - a.length)
        .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    if (names.length === 0) {
        return <>{text}</>;
    }

    const parts = text.split(new RegExp(`(@(?:${names.join('|')}))`, 'gi'));

    return (
        <>
            {parts.map((part, i) =>
                i % 2 ? (
                    <span
                        key={i}
                        className="rounded bg-lamp/20 px-0.5 font-semibold"
                    >
                        {part}
                    </span>
                ) : (
                    part
                ),
            )}
        </>
    );
}

/** Put labels on a chat, or make a new one by typing its name. */
function LabelPicker({
    conversation,
    labels,
}: {
    conversation: ActiveConversation;
    labels: Label[];
}) {
    const [q, setQ] = useState('');
    const on = new Set(conversation.labels.map((l) => l.id));
    const typed = q.trim();
    const shown = labels.filter((l) =>
        l.name.toLowerCase().includes(typed.toLowerCase()),
    );
    const exact = labels.find(
        (l) => l.name.toLowerCase() === typed.toLowerCase(),
    );
    const options = {
        preserveScroll: true,
        preserveState: true,
        only: LIVE,
    };

    const toggle = (id: number) =>
        router.put(
            `/conversations/${conversation.id}/labels`,
            {
                label_ids: on.has(id)
                    ? [...on].filter((x) => x !== id)
                    : [...on, id],
            },
            options,
        );

    const add = () =>
        typed &&
        router.post(
            '/labels',
            { name: typed, conversation_id: conversation.id },
            { ...options, onSuccess: () => setQ('') },
        );

    return (
        <Popover onOpenChange={(open) => !open && setQ('')}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground"
                            aria-label={t('Labels')}
                        >
                            <Tag />
                        </Button>
                    </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>{t('Labels')}</TooltipContent>
            </Tooltip>
            <PopoverContent align="end" className="w-64 p-1.5">
                <input
                    autoFocus
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();

                            if (exact) {
                                toggle(exact.id);
                            } else {
                                add();
                            }
                        }
                    }}
                    maxLength={40}
                    placeholder={t('Find or add a label')}
                    aria-label={t('Find or add a label')}
                    className="h-8 w-full rounded-md bg-muted px-2.5 text-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
                />
                <ul className="mt-1 max-h-64 overflow-y-auto">
                    {shown.map((l) => (
                        <li key={l.id}>
                            <button
                                type="button"
                                role="menuitemcheckbox"
                                aria-checked={on.has(l.id)}
                                onClick={() => toggle(l.id)}
                                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] focus-visible:outline-none"
                            >
                                <span
                                    className={cn(
                                        'grid size-4 shrink-0 place-items-center rounded border border-input',
                                        on.has(l.id) &&
                                            'border-primary bg-primary text-primary-foreground',
                                    )}
                                >
                                    {on.has(l.id) && (
                                        <Check className="size-3" />
                                    )}
                                </span>
                                <LabelChip label={l} />
                            </button>
                        </li>
                    ))}
                    {typed && !exact && (
                        <li>
                            <button
                                type="button"
                                onClick={add}
                                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground focus-visible:bg-foreground/[0.06] focus-visible:outline-none"
                            >
                                <Plus className="size-4" />
                                {t('Add “:typed”', { typed })}
                            </button>
                        </li>
                    )}
                    {labels.length === 0 && !typed && (
                        <li className="px-2 py-3 text-xs text-muted-foreground">
                            {t(
                                'No labels yet. Type a name, such as Order or Complaint, to add the first one.',
                            )}
                        </li>
                    )}
                </ul>
                <div className="mt-1 border-t pt-1">
                    <Link
                        href="/settings/labels"
                        className="block rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                    >
                        {t('Rename or remove labels')}
                    </Link>
                </div>
            </PopoverContent>
        </Popover>
    );
}

function MessageBubble({
    m,
    conversationId,
    group,
    joined,
}: {
    m: Bubble;
    conversationId: number;
    group: boolean;
    joined: boolean;
}) {
    const reply = () => quoteMessage(conversationId, quoteOf(m));

    const mine = m.from_me;
    const image = m.media?.url && m.media.mime?.startsWith('image/');
    // In groups, each person gets an avatar and their own colour, so a run reads as theirs.
    const person = group && !mine;
    const stamp = (
        <span
            className={cn(
                'flex items-center justify-end gap-1 text-2xs text-muted-foreground tabular-nums',
                // Beside the last words when there is room, under them when not.
                m.body ? 'float-right mt-1.5 ml-3' : 'mt-0.5',
                image &&
                    !m.body &&
                    'absolute right-3 bottom-2.5 rounded-full bg-black/45 px-1.5 py-0.5 text-white',
            )}
        >
            {clockTime(m.at)}
            {mine && ['sent', 'delivered', 'read'].includes(m.status) && (
                <CheckCheck
                    className={cn(
                        'size-3.5',
                        m.status === 'read' && 'text-primary',
                    )}
                    aria-label={
                        m.status === 'read'
                            ? t('Read')
                            : m.status === 'delivered'
                              ? t('Delivered')
                              : t('Sent')
                    }
                />
            )}
            {m.status === 'pending' && (
                <Clock3 className="size-3" aria-label={t('Sending')} />
            )}
            {m.status === 'failed' && (
                <span className="text-destructive">
                    {t('Not sent')}
                    {m.id > 0 && m.error && `: ${m.error}`}
                </span>
            )}
        </span>
    );

    return (
        <motion.li
            layout="position"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={spring}
            style={{ originX: mine ? 1 : 0, originY: 1 }}
            className={cn(
                'group/msg flex items-start gap-2',
                mine ? 'justify-end' : 'justify-start',
                !joined && 'pt-2.5',
                m.id < 0 && m.status === 'failed' && 'flex-wrap',
            )}
        >
            {person &&
                (joined ? (
                    <span aria-hidden className="w-8 shrink-0" />
                ) : (
                    <Avatar
                        name={m.sender ?? '?'}
                        className="size-8 text-[0.6875rem]"
                    />
                ))}
            <div
                className={cn(
                    'relative max-w-[min(36rem,80%)] rounded-2xl px-3 py-2 text-[0.9375rem] leading-relaxed',
                    mine
                        ? 'bg-bubble-out text-foreground'
                        : 'bg-bubble-in text-foreground',
                    !joined && (mine ? 'rounded-tr-md' : 'rounded-tl-md'),
                    image && 'p-1.5',
                    m.status === 'failed' && 'ring-1 ring-destructive/50',
                    m.reactions.length > 0 && 'mb-3',
                )}
            >
                {!joined && (group || mine) && m.sender && (
                    <p
                        data-who={person ? '' : undefined}
                        style={
                            person
                                ? ({
                                      '--who': hue(m.sender),
                                  } as React.CSSProperties)
                                : undefined
                        }
                        className={cn(
                            'mb-0.5 text-xs font-semibold',
                            mine ? 'text-primary' : 'text-(--who-ink)',
                            image && 'px-1.5 pt-0.5',
                        )}
                    >
                        {m.sender}
                    </p>
                )}
                {m.quoted && (
                    <blockquote className="mb-1.5 line-clamp-3 rounded-lg bg-foreground/[0.04] px-2.5 py-1.5 text-sm text-muted-foreground">
                        {m.quoted}
                    </blockquote>
                )}
                {m.media && <Media id={m.id} media={m.media} type={m.type} />}
                {m.body ? (
                    <p
                        className={cn(
                            'flow-root break-words whitespace-pre-wrap',
                            image && 'px-1.5 pt-1',
                        )}
                    >
                        <Linkified text={m.body} />
                        {stamp}
                    </p>
                ) : (
                    stamp
                )}
                {m.reactions.length > 0 && (
                    <Reactions list={m.reactions} mine={mine} />
                )}
            </div>
            {m.quotable && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button
                            type="button"
                            onClick={reply}
                            aria-label={t('Reply to this message')}
                            className={cn(
                                'grid size-7 shrink-0 place-items-center self-center rounded-full text-muted-foreground opacity-0 transition-opacity group-hover/msg:opacity-100 hover:bg-foreground/[0.07] hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                mine && '-order-1',
                            )}
                        >
                            <Reply className="size-4" />
                        </button>
                    </TooltipTrigger>
                    <TooltipContent>{t('Reply')}</TooltipContent>
                </Tooltip>
            )}
            {m.id < 0 && m.status === 'failed' && (
                <div className="flex basis-full flex-wrap items-center justify-end gap-x-3 gap-y-1 text-2xs">
                    {m.error && (
                        <span className="text-destructive">{m.error}</span>
                    )}
                    <button
                        type="button"
                        onClick={() => resendReply(-m.id)}
                        className="font-medium text-primary hover:underline"
                    >
                        {t('Send again')}
                    </button>
                    <button
                        type="button"
                        onClick={() => dropReply(-m.id)}
                        className="font-medium text-muted-foreground hover:underline"
                    >
                        {t('Remove')}
                    </button>
                </div>
            )}
        </motion.li>
    );
}

function Media({
    id,
    media,
    type,
}: {
    id: number;
    media: NonNullable<Bubble['media']>;
    type: string;
}) {
    if (!media.url) {
        return (
            <p className="mb-1 flex items-center gap-2 rounded-lg bg-foreground/[0.04] px-3 py-2 text-sm text-muted-foreground">
                <FileText className="size-4" />
                {media.name ??
                    (media.mime?.startsWith('video/')
                        ? t('Video')
                        : media.mime?.startsWith('image/')
                          ? t('Photo')
                          : t('File'))}{' '}
                {t('(not downloaded: too large, or it could not be fetched)')}
            </p>
        );
    }

    if (media.mime?.startsWith('image/')) {
        return (
            <button
                type="button"
                onClick={() => type !== 'sticker' && openPicture(id)}
                aria-label={type === 'sticker' ? undefined : t('Open picture')}
                className={cn(
                    'block w-full rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    type === 'sticker'
                        ? 'w-auto cursor-default'
                        : 'cursor-zoom-in',
                )}
            >
                <img
                    src={media.url}
                    alt={
                        type === 'sticker'
                            ? t('Sticker')
                            : (media.name ?? t('Image'))
                    }
                    loading="lazy"
                    className={cn(
                        'rounded-xl object-cover',
                        type === 'sticker'
                            ? 'size-32 bg-transparent'
                            : 'max-h-80 w-full',
                    )}
                />
            </button>
        );
    }

    // GIFs play on their own, silent and looping, as WhatsApp shows them.
    if (type === 'gif') {
        return (
            <video
                src={media.url}
                autoPlay
                loop
                muted
                playsInline
                aria-label={t('GIF')}
                className="mb-1 max-h-80 rounded-xl"
            />
        );
    }

    if (media.mime?.startsWith('video/')) {
        return (
            <video
                src={media.url}
                controls
                preload="metadata"
                className="mb-1 max-h-80 rounded-xl"
            />
        );
    }

    if (media.mime?.startsWith('audio/')) {
        return (
            <audio
                src={media.url}
                controls
                preload="metadata"
                className="mb-1 h-10 max-w-full"
            />
        );
    }

    return (
        <a
            href={media.url}
            target="_blank"
            rel="noreferrer"
            className="mb-1 flex min-w-56 items-center gap-3 rounded-xl bg-foreground/[0.04] px-3 py-2.5 transition-colors hover:bg-foreground/[0.07]"
        >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-(--line-soft) text-(--line)">
                <FileText className="size-4" />
            </span>
            <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                    {media.name ?? t('Document')}
                </span>
                <span className="text-2xs text-muted-foreground">
                    {fileSize(media.size)}
                </span>
            </span>
        </a>
    );
}

function Composer({
    conversation,
    device,
    users,
    onSent,
}: {
    conversation: ActiveConversation;
    device: Device;
    users: Person[];
    onSent: () => void;
}) {
    const me = usePage().props.auth.user;
    const [mode, setMode] = useState<'reply' | 'note'>('reply');
    const form = useForm<{ text: string; file: File | null }>({
        text: '',
        file: null,
    });
    const note = useForm<{ body: string }>({ body: '' });
    const fileInput = useRef<HTMLInputElement>(null);
    const textarea = useRef<HTMLTextAreaElement>(null);
    const [mention, setMention] = useState<{
        start: number;
        query: string;
    } | null>(null);
    const [pick, setPick] = useState(0);
    const email = device.channel === 'email';
    const closed = useWindowClosed(conversation);
    const connected = device.status === 'open' && !closed;
    const noting = mode === 'note';
    const quote = useQuote(conversation.id);
    // A finished recording goes out at once, quoting what the reply box quotes.
    const voice = useVoiceRecorder((file) => {
        onSent();
        queueReply(conversation.id, '', file, quote, true);
        quoteMessage(conversation.id, null);
    });
    const recording = !noting && voice.recording;
    const stopRecording = voice.cancel;

    // A recording belongs to the chat it was started in: opening another throws it away.
    useEffect(() => stopRecording, [conversation.id, stopRecording]);
    const canRecordHere =
        !noting &&
        !email &&
        connected &&
        !form.data.file &&
        form.data.text.trim() === '';

    // Choosing Reply on a message brings the cursor here.
    useEffect(() => {
        if (quote) {
            setMode('reply');
            requestAnimationFrame(() => textarea.current?.focus());
        }
    }, [quote]);
    const value = noting ? note.data.body : form.data.text;

    // Grow with the text, up to about eight lines.
    useLayoutEffect(() => {
        const el = textarea.current;

        if (el) {
            el.style.height = 'auto';
            el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
        }
    }, [value]);

    const matches = mention
        ? users
              .filter(
                  (u) =>
                      u.id !== me.id &&
                      u.name
                          .toLowerCase()
                          .includes(mention.query.toLowerCase()),
              )
              .slice(0, 6)
        : [];

    const setValue = (text: string) =>
        noting ? note.setData('body', text) : form.setData('text', text);

    const switchTo = (next: 'reply' | 'note') => {
        voice.cancel();
        setMode(next);
        setMention(null);
        requestAnimationFrame(() => textarea.current?.focus());
    };

    // In a note, "@" followed by letters opens the list of staff to mention.
    const type = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setValue(e.target.value);

        if (!noting) {
            return;
        }

        const caret = e.target.selectionStart;
        const m = e.target.value
            .slice(0, caret)
            .match(/(?:^|\s)@([^\s@]{0,30})$/);
        setMention(m ? { start: caret - m[1].length - 1, query: m[1] } : null);
        setPick(0);
    };

    const choose = (u: Person) => {
        const el = textarea.current;

        if (!el || !mention) {
            return;
        }

        const caret = el.selectionStart;
        setValue(
            `${value.slice(0, mention.start)}@${u.name} ${value.slice(caret)}`,
        );
        setMention(null);
        const at = mention.start + u.name.length + 2;
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(at, at);
        });
    };

    const canSend = noting
        ? !note.processing && note.data.body.trim() !== ''
        : connected &&
          (form.data.text.trim() !== '' || form.data.file !== null);

    const send = () => {
        if (!canSend) {
            return;
        }

        onSent();
        const options = {
            preserveScroll: true,
            preserveState: true,
            only: LIVE,
        };

        if (noting) {
            note.post(`/conversations/${conversation.id}/notes`, {
                ...options,
                onSuccess: () => {
                    note.reset();
                    textarea.current?.focus();
                },
            });

            return;
        }

        // Clear the box at once; the reply goes out in the background, in order (see outbox.ts).
        queueReply(
            conversation.id,
            form.data.text.trim(),
            form.data.file,
            quote,
        );
        quoteMessage(conversation.id, null);
        form.reset();
        form.clearErrors();

        if (fileInput.current) {
            fileInput.current.value = '';
        }

        textarea.current?.focus();
    };

    const error = noting ? note.errors.body : form.errors.text;

    return (
        <div className="px-3 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-5 lg:pb-4">
            <div className="mx-auto max-w-3xl">
                <div
                    role="tablist"
                    aria-label={t('Reply or note')}
                    className="mb-2 flex items-center gap-1"
                >
                    {(
                        [
                            ['reply', t('Reply'), SendHorizontal],
                            ['note', t('Note'), Lock],
                        ] as const
                    ).map(([key, label, Icon]) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={mode === key}
                            onClick={() => switchTo(key)}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                mode === key &&
                                    (key === 'note'
                                        ? 'bg-lamp/15 text-foreground'
                                        : 'bg-foreground/[0.07] text-foreground'),
                            )}
                        >
                            <Icon
                                className={cn(
                                    'size-3.5',
                                    key === 'note' &&
                                        mode === key &&
                                        'text-lamp',
                                )}
                            />
                            {label}
                        </button>
                    ))}
                    <p className="ml-auto hidden min-w-0 items-center gap-1.5 truncate text-2xs text-muted-foreground lg:flex">
                        {noting ? (
                            <>
                                <Lock className="size-3 shrink-0 text-lamp" />
                                <span className="truncate">
                                    {t('Only your team sees notes')}
                                </span>
                            </>
                        ) : (
                            connected && (
                                <>
                                    <LineDot color={device.color} />
                                    <span className="truncate">
                                        {t('From :name', { name: device.name })}
                                        ,{' '}
                                        {email
                                            ? t('Ctrl or ⌘ + Enter sends')
                                            : t(
                                                  'Enter sends, Shift+Enter for a new line',
                                              )}
                                    </span>
                                </>
                            )
                        )}
                    </p>
                </div>

                <AnimatePresence>
                    {!noting && connected && quote && (
                        <motion.div
                            initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                            animate={{
                                opacity: 1,
                                height: 'auto',
                                marginBottom: 8,
                            }}
                            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                            transition={{
                                duration: 0.18,
                                ease: [0.2, 0.8, 0.2, 1],
                            }}
                            className="flex items-center gap-2 overflow-hidden rounded-xl bg-foreground/[0.05] px-3 py-2 text-sm"
                        >
                            <Reply className="size-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-xs font-semibold text-primary">
                                    {t('Replying to')}{' '}
                                    {quote.sender ?? t('a message')}
                                </span>
                                <span className="block truncate text-muted-foreground">
                                    {quote.text}
                                </span>
                            </span>
                            <button
                                type="button"
                                onClick={() =>
                                    quoteMessage(conversation.id, null)
                                }
                                className="rounded-md p-0.5 text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground"
                                aria-label={t('Cancel reply')}
                            >
                                <X className="size-4" />
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>

                <AnimatePresence>
                    {!noting && form.data.file && (
                        <motion.div
                            initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                            animate={{
                                opacity: 1,
                                height: 'auto',
                                marginBottom: 8,
                            }}
                            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                            transition={{
                                duration: 0.18,
                                ease: [0.2, 0.8, 0.2, 1],
                            }}
                            className="flex items-center gap-2 overflow-hidden rounded-xl bg-foreground/[0.05] px-3 py-2 text-sm"
                        >
                            <Paperclip className="size-4 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">
                                {form.data.file.name}
                            </span>
                            <span className="text-2xs text-muted-foreground">
                                {fileSize(form.data.file.size)}
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    form.setData('file', null);

                                    if (fileInput.current) {
                                        fileInput.current.value = '';
                                    }
                                }}
                                className="rounded-md p-0.5 text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground"
                                aria-label={t('Remove attachment')}
                            >
                                <X className="size-4" />
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>

                {!noting && connected && (
                    <ReplyRecipients info={conversation} />
                )}

                {!noting && !connected ? (
                    <ReplyBlocked
                        device={device}
                        conversationId={conversation.id}
                        only={LIVE}
                        onNote={() => switchTo('note')}
                    />
                ) : recording ? (
                    <RecordingBar voice={voice} />
                ) : (
                    <div
                        className={cn(
                            'relative flex items-end gap-1.5 rounded-2xl border p-1.5 transition-[box-shadow,background-color,border-color]',
                            noting
                                ? 'border-lamp/40 bg-lamp/[0.06] focus-within:ring-3 focus-within:ring-lamp/20'
                                : 'border-input bg-card focus-within:border-primary/50 focus-within:ring-3 focus-within:ring-primary/10',
                        )}
                    >
                        {matches.length > 0 && (
                            <ul
                                role="listbox"
                                aria-label={t('Mention someone')}
                                className="absolute bottom-full left-2 z-20 mb-2 w-64 rounded-xl glass p-1"
                            >
                                {matches.map((u, i) => (
                                    <li
                                        key={u.id}
                                        role="option"
                                        aria-selected={i === pick}
                                    >
                                        <button
                                            type="button"
                                            onMouseDown={(e) => {
                                                e.preventDefault();
                                                choose(u);
                                            }}
                                            className={cn(
                                                'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm',
                                                i === pick &&
                                                    'bg-foreground/[0.07]',
                                            )}
                                        >
                                            <Avatar
                                                name={u.name}
                                                className="size-6 text-[0.5625rem]"
                                            />
                                            <span className="truncate">
                                                {u.name}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}

                        {noting ? (
                            <span
                                aria-hidden
                                className="grid size-9 shrink-0 place-items-center text-lamp"
                            >
                                <Lock className="size-4" />
                            </span>
                        ) : (
                            <>
                                <input
                                    ref={fileInput}
                                    type="file"
                                    className="sr-only"
                                    tabIndex={-1}
                                    onChange={(e) =>
                                        form.setData(
                                            'file',
                                            e.target.files?.[0] ?? null,
                                        )
                                    }
                                />
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="shrink-0 rounded-xl text-muted-foreground"
                                            disabled={!connected}
                                            onClick={() =>
                                                fileInput.current?.click()
                                            }
                                            aria-label={t('Attach file')}
                                        >
                                            <Paperclip />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        {t(
                                            'Attach an image, video or document (up to 16 MB)',
                                        )}
                                    </TooltipContent>
                                </Tooltip>
                            </>
                        )}

                        <textarea
                            ref={textarea}
                            rows={1}
                            value={value}
                            disabled={!noting && !connected}
                            onChange={type}
                            onBlur={() => setMention(null)}
                            onKeyDown={(e) => {
                                if (matches.length > 0) {
                                    if (
                                        e.key === 'ArrowDown' ||
                                        e.key === 'ArrowUp'
                                    ) {
                                        e.preventDefault();
                                        const step =
                                            e.key === 'ArrowDown' ? 1 : -1;
                                        setPick(
                                            (p) =>
                                                (p + step + matches.length) %
                                                matches.length,
                                        );

                                        return;
                                    }

                                    if (e.key === 'Enter' || e.key === 'Tab') {
                                        e.preventDefault();
                                        choose(matches[pick]);

                                        return;
                                    }

                                    if (e.key === 'Escape') {
                                        setMention(null);

                                        return;
                                    }
                                }

                                if (e.key === 'Escape' && quote) {
                                    quoteMessage(conversation.id, null);

                                    return;
                                }

                                if (
                                    e.key === 'Enter' &&
                                    (email && !noting
                                        ? e.ctrlKey || e.metaKey
                                        : !e.shiftKey) &&
                                    !e.nativeEvent.isComposing
                                ) {
                                    e.preventDefault();
                                    send();
                                }
                            }}
                            placeholder={
                                noting
                                    ? t(
                                          'Write a note for your team. Type @ to mention someone.',
                                      )
                                    : form.data.file
                                      ? email
                                          ? t('Write the email (optional)')
                                          : t('Add a caption (optional)')
                                      : t('Reply from :name', {
                                            name: device.name,
                                        })
                            }
                            aria-label={noting ? t('Note') : t('Message')}
                            className="max-h-[200px] min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-[0.9375rem] leading-snug placeholder:text-muted-foreground focus-visible:outline-none disabled:cursor-not-allowed"
                        />

                        {canRecordHere ? (
                            <MicButton voice={voice} />
                        ) : (
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        type="button"
                                        size="icon"
                                        onClick={send}
                                        disabled={!canSend}
                                        className={cn(
                                            'shrink-0 rounded-xl transition-[transform,background-color] duration-150 active:scale-90',
                                            noting
                                                ? 'bg-lamp text-[#2b1d00] hover:bg-lamp/90'
                                                : 'bg-primary text-primary-foreground hover:bg-primary/90',
                                        )}
                                        aria-label={
                                            noting ? t('Add note') : t('Send')
                                        }
                                    >
                                        {noting ? (
                                            <Check />
                                        ) : (
                                            <SendHorizontal />
                                        )}
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                    {noting
                                        ? t('Add note (Enter)')
                                        : email
                                          ? t('Send (Ctrl or ⌘ + Enter)')
                                          : t('Send (Enter)')}
                                </TooltipContent>
                            </Tooltip>
                        )}
                    </div>
                )}

                {(error || (!noting && voice.error)) && (
                    <p
                        role="alert"
                        className="px-2 pt-1.5 text-sm text-destructive"
                    >
                        {error || voice.error}
                    </p>
                )}
            </div>
        </div>
    );
}

type DownLine = Pick<
    Device,
    'id' | 'name' | 'color' | 'status' | 'offline_since'
>;

function LinesDown() {
    const lines = (usePage().props.linesDown ?? []) as DownLine[];

    return (
        <AnimatePresence initial={false}>
            {lines.length > 0 && (
                <motion.div
                    key="down"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
                    className="overflow-hidden border-b"
                >
                    <Link
                        href="/settings/lines"
                        className="group flex items-center gap-2.5 bg-destructive/[0.06] px-4 py-2.5 text-xs transition-colors hover:bg-destructive/[0.1]"
                    >
                        <TriangleAlert className="size-4 shrink-0 text-destructive" />
                        <span className="min-w-0 flex-1 truncate">
                            <span className="font-medium">
                                {lines.length === 1
                                    ? t(':name is disconnected', {
                                          name: lines[0].name,
                                      })
                                    : t(':count lines disconnected', {
                                          count: lines.length,
                                      })}
                            </span>
                            <span className="text-muted-foreground">
                                {' '}
                                {t('(no new messages)')}
                            </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-destructive">
                            {t('Fix')}
                            <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                    </Link>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
