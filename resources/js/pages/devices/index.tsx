import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    BellRing,
    Inbox,
    LayoutGrid,
    LayoutList,
    Check,
    MessagesSquare,
    MoreHorizontal,
    Pencil,
    Plug,
    Plus,
    QrCode,
    RefreshCw,
    Sparkles,
    Trash2,
    TriangleAlert,
    Unlink,
    Users,
    WifiOff,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { CopyId } from '@/components/chat/copy-id';
import { LineDot } from '@/components/chat/line';
import { ConnectDialog } from '@/components/lines/connect-dialog';
import type { Webhook } from '@/components/lines/connect-dialog';
import { kinds } from '@/components/lines/kinds';
import { NamePlate } from '@/components/lines/name-plate';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import {
    api,
    clockTime,
    dailyActivity,
    duration,
    formatPhone,
    listTime,
    statusTone,
} from '@/lib/chat';
import { useManager } from '@/hooks/use-manager';
import { cn } from '@/lib/utils';
import type { AlertSummary, Device, DeviceLive, LineColor } from '@/types/chat';

type TicketRuleOption = { id: number; name: string; enabled: boolean };

type Props = {
    devices: Device[];
    colors: LineColor[];
    ticketRules: TicketRuleOption[];
    gatewayError: string | null;
    alerts: AlertSummary;
    webhook: Webhook | null;
};

const ease = [0.2, 0.8, 0.2, 1] as const;

const colorNames: Record<LineColor, string> = {
    cobalt: 'Cobalt',
    teal: 'Teal',
    plum: 'Plum',
    ember: 'Ember',
    moss: 'Moss',
    rose: 'Rose',
    lagoon: 'Lagoon',
    saffron: 'Saffron',
};

/** What a line needs from you: nothing, a reconnect, a scan in progress, or a first link. */
type LineState = 'connected' | 'down' | 'waiting' | 'unlinked';

function lineState(device: Device): LineState {
    if (device.status === 'open') {
        return 'connected';
    }

    if (
        device.channel !== 'whatsapp' ||
        (device.phone && device.offline_since)
    ) {
        return 'down';
    }

    return statusTone(device.status) === 'wait' ? 'waiting' : 'unlinked';
}

// Lines that need someone come first; the rest keep the order they were added in.
const urgency: Record<LineState, number> = {
    down: 0,
    waiting: 1,
    unlinked: 2,
    connected: 3,
};

export default function Devices({
    devices,
    colors,
    ticketRules,
    gatewayError,
    alerts,
    webhook,
}: Props) {
    const flash = usePage().flash as
        | { pairing?: number; webhook?: number }
        | undefined;
    const [connecting, setConnecting] = useState<Device | 'new' | null>(null);
    const [editing, setEditing] = useState<Device | null>(null);
    const [pairing, setPairing] = useState<Device | null>(null);
    const [removing, setRemoving] = useState<Device | null>(null);
    const [grouping, setGrouping] = useState<Device | null>(null);
    const [view, setView] = useState<'grid' | 'list'>(() =>
        typeof window !== 'undefined' &&
        window.localStorage.getItem('lines-view') === 'list'
            ? 'list'
            : 'grid',
    );

    useEffect(() => {
        window.localStorage.setItem('lines-view', view);
    }, [view]);

    // A number that was just added goes straight to its QR code.
    useEffect(() => {
        const created = devices.find((d) => d.id === flash?.pairing);

        if (created) {
            setPairing(created);
        }
    }, [flash?.pairing, devices]);

    // A new official number still needs its webhook set at Meta: show what to paste there.
    const shownWebhook = useRef<number | null>(null);
    useEffect(() => {
        const created = devices.find((d) => d.id === flash?.webhook);

        if (created && shownWebhook.current !== created.id) {
            shownWebhook.current = created.id;
            setConnecting(created);
        }
    }, [flash?.webhook, devices]);

    /** Put a line back on: a QR code for linked numbers, the connection details for the rest. */
    const reconnect = (d: Device) =>
        d.channel === 'whatsapp' ? setPairing(d) : setConnecting(d);
    const manager = useManager();
    const add = manager ? (
        <Button onClick={() => setConnecting('new')}>
            <Plus /> Add line
        </Button>
    ) : null;

    const nextColor =
        colors.find((c) => !devices.some((d) => d.color === c)) ?? colors[0];
    const sorted = [...devices].sort(
        (a, b) => urgency[lineState(a)] - urgency[lineState(b)] || a.id - b.id,
    );

    return (
        <>
            <Head title="Lines" />

            <div className="mx-auto w-full max-w-[96rem] px-4 py-6 md:px-6 md:py-8">
                <header className="flex items-center justify-between gap-4">
                    <h1 className="text-sm font-medium text-muted-foreground">
                        Lines
                    </h1>
                    {add}
                </header>

                <Summary devices={devices} alerts={alerts} />

                {gatewayError && (
                    <div
                        role="alert"
                        className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/[0.06] px-4 py-3 text-sm"
                    >
                        <WifiOff className="mt-0.5 size-4 shrink-0 text-destructive" />
                        <div>
                            <p className="font-medium">
                                Couldn't reach the WhatsApp gateway.
                            </p>
                            <p className="text-muted-foreground">
                                {gatewayError.replace(
                                    /^Could not reach the WhatsApp Gateway\.\s*/i,
                                    '',
                                )}{' '}
                                The statuses below are the last ones known.
                            </p>
                        </div>
                    </div>
                )}

                {devices.length === 0 ? (
                    <EmptyLines add={add} />
                ) : (
                    <>
                        <div className="mt-10 flex items-center justify-between gap-3">
                            <h2 className="text-sm font-medium text-muted-foreground tabular-nums">
                                {devices.length}{' '}
                                {devices.length === 1 ? 'line' : 'lines'}
                            </h2>
                            <ViewSwitch value={view} onChange={setView} />
                        </div>
                        {view === 'grid' ? (
                            <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-4">
                                <AnimatePresence initial={false}>
                                    {sorted.map((device) => (
                                        <LineCard
                                            key={device.id}
                                            device={device}
                                            ticketRules={ticketRules}
                                            onPair={() => reconnect(device)}
                                            onEdit={() => setEditing(device)}
                                            onRemove={() => setRemoving(device)}
                                            onGroups={() => setGrouping(device)}
                                        />
                                    ))}
                                </AnimatePresence>
                            </ul>
                        ) : (
                            <LineTable
                                devices={sorted}
                                ticketRules={ticketRules}
                                onPair={reconnect}
                                onEdit={setEditing}
                                onRemove={setRemoving}
                                onGroups={setGrouping}
                            />
                        )}
                    </>
                )}
            </div>

            <LineForm
                key={editing?.id ?? 'none'}
                device={editing}
                colors={colors}
                ticketRules={ticketRules}
                onClose={() => setEditing(null)}
            />
            {connecting && (
                <ConnectDialog
                    key={connecting === 'new' ? 'new' : connecting.id}
                    target={connecting}
                    colors={colors}
                    colorNames={colorNames}
                    defaultColor={nextColor}
                    webhook={webhook}
                    onClose={() => setConnecting(null)}
                />
            )}
            <PairDialog device={pairing} onClose={() => setPairing(null)} />
            <RemoveDialog device={removing} onClose={() => setRemoving(null)} />
            <GroupsDialog device={grouping} onClose={() => setGrouping(null)} />
        </>
    );
}

function EmptyLines({ add }: { add: React.ReactNode }) {
    return (
        <div className="mt-10 grid place-items-center rounded-2xl border border-dashed bg-card/60 px-6 py-16 text-center">
            <div className="flex -space-x-1.5" aria-hidden>
                {(['teal', 'saffron', 'rose', 'cobalt'] as LineColor[]).map(
                    (c) => (
                        <LineDot
                            key={c}
                            color={c}
                            className="size-4 ring-4 ring-card"
                        />
                    ),
                )}
            </div>
            <h2 className="mt-5 text-lg font-semibold">Add your first line</h2>
            <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
                Link a WhatsApp number or connect a mailbox, and its messages
                arrive in the Inbox.
            </p>
            <div className="mt-6">{add}</div>
        </div>
    );
}

type RowActions = {
    onPair: () => void;
    onEdit: () => void;
    onRemove: () => void;
    onGroups: () => void;
};

const stateWords: Record<LineState, string> = {
    connected: 'Connected',
    down: 'Disconnected',
    waiting: 'Waiting for scan',
    unlinked: 'Not linked',
};

/** "Connected", or "Disconnected for 9 hr" with the clock time on hover. */
function StateText({
    device,
    state,
    className,
}: {
    device: Device;
    state: LineState;
    className?: string;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-2 text-xs tabular-nums',
                state === 'down' ? 'text-destructive' : 'text-muted-foreground',
                className,
            )}
            title={
                state === 'down' && device.offline_since
                    ? `Since ${clockTime(device.offline_since)}`
                    : undefined
            }
        >
            <Lamp state={state} />
            {stateWords[state]}
            {state === 'down' &&
                device.offline_since &&
                ` for ${duration(device.offline_since)}`}
        </span>
    );
}

/** Messages today and over the last two weeks, counted in the viewer's own days. */
function traffic(device: Device): { today: number; fortnight: number } {
    const days = dailyActivity(device.activity);
    const total = (d: { received: number; sent: number }) =>
        d.received + d.sent;

    return {
        today: total(days.at(-1)!),
        fortnight: days.reduce((n, d) => n + total(d), 0),
    };
}

function ViewSwitch({
    value,
    onChange,
}: {
    value: 'grid' | 'list';
    onChange: (v: 'grid' | 'list') => void;
}) {
    const options = [
        { key: 'grid', label: 'Grid', icon: LayoutGrid },
        { key: 'list', label: 'List', icon: LayoutList },
    ] as const;

    return (
        <div
            role="radiogroup"
            aria-label="Show lines as"
            className="flex rounded-lg bg-muted p-0.5"
        >
            {options.map(({ key, label, icon: Icon }) => (
                <button
                    key={key}
                    role="radio"
                    aria-checked={value === key}
                    onClick={() => onChange(key)}
                    className={cn(
                        'relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        value === key && 'text-foreground',
                    )}
                >
                    {value === key && (
                        <motion.span
                            layoutId="lines-view-pill"
                            transition={{
                                type: 'spring',
                                stiffness: 520,
                                damping: 38,
                            }}
                            className="absolute inset-0 rounded-md bg-card shadow-[0_1px_2px_rgb(16_24_36/0.08)]"
                        />
                    )}
                    <Icon className="relative size-3.5" />
                    <span className="relative">{label}</span>
                </button>
            ))}
        </div>
    );
}

/** One line as a card: whose number it is, how it is, and what it has handled. */
function LineCard({
    device,
    ticketRules,
    onPair,
    onEdit,
    onRemove,
    onGroups,
}: RowActions & { device: Device; ticketRules: TicketRuleOption[] }) {
    const state = lineState(device);
    const open = device.open_count ?? 0;
    const { today, fortnight } = traffic(device);

    return (
        <motion.li
            layout
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.16 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 38 }}
            data-line={device.color}
            className={cn(
                'flex flex-col overflow-hidden rounded-2xl border bg-card',
                state === 'down' && 'border-destructive/40',
            )}
        >
            <div
                className={cn(
                    'relative flex-1 px-5 pt-4 pb-5',
                    state === 'down'
                        ? 'bg-destructive/[0.07]'
                        : 'bg-(--line-soft)',
                )}
            >
                <div className="flex items-center justify-between gap-2">
                    <StateText device={device} state={state} />
                    <div className="-mr-2">
                        <LineMenu
                            device={device}
                            state={state}
                            onEdit={onEdit}
                            onRemove={onRemove}
                            onGroups={onGroups}
                            onConnection={onPair}
                        />
                    </div>
                </div>
                <h3 className="mt-3 truncate text-lg leading-tight font-semibold tracking-tight">
                    {device.name}
                </h3>
                {device.phone || device.address ? (
                    <>
                        <p
                            className={cn(
                                'mt-1 truncate text-[0.9375rem] font-medium tabular-nums',
                                state === 'connected'
                                    ? 'text-(--line)'
                                    : 'text-foreground/70',
                            )}
                        >
                            {device.address ?? formatPhone(device.phone)}
                        </p>
                        <p
                            className={cn(
                                'text-xs text-muted-foreground',
                                state !== 'down' && 'truncate',
                            )}
                        >
                            {(state === 'down' && device.last_error) ||
                                (device.channel === 'email'
                                    ? 'Email'
                                    : device.channel === 'whatsapp_cloud'
                                      ? `Official WhatsApp${device.wa_name ? ` · ${device.wa_name}` : ''}`
                                      : (device.wa_name ?? 'No WhatsApp name'))}
                        </p>
                    </>
                ) : (
                    <p className="mt-1 text-sm text-muted-foreground">
                        {state === 'waiting'
                            ? 'Waiting for the phone to scan'
                            : 'No number linked yet'}
                    </p>
                )}
            </div>

            <dl className="grid grid-cols-3 divide-x border-y">
                {[
                    {
                        label: 'Open chats',
                        value: open,
                        href: open > 0 ? `/inbox?line=${device.id}` : null,
                    },
                    { label: 'Today', value: today, href: null },
                    { label: 'Last 14 days', value: fortnight, href: null },
                ].map((stat) => {
                    const body = (
                        <>
                            <dd
                                className={cn(
                                    'text-xl font-semibold tracking-tight tabular-nums',
                                    stat.value === 0 &&
                                        'text-muted-foreground/60',
                                )}
                            >
                                {stat.value}
                            </dd>
                            <dt className="text-2xs text-muted-foreground">
                                {stat.label}
                            </dt>
                        </>
                    );

                    return stat.href ? (
                        <Link
                            key={stat.label}
                            href={stat.href}
                            className="flex flex-col-reverse px-4 py-3 transition-colors hover:bg-foreground/[0.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                        >
                            {body}
                        </Link>
                    ) : (
                        <div
                            key={stat.label}
                            className="flex flex-col-reverse px-4 py-3"
                        >
                            {body}
                        </div>
                    );
                })}
            </dl>

            <div className="flex items-center justify-between gap-2 border-b px-5 py-2.5 text-xs">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
                    <Sparkles className="size-3.5 shrink-0" />
                    <span className="truncate">
                        {device.ticket_rule_name ?? 'No auto-ticket rule'}
                    </span>
                </span>
                <AutoTicketToggle
                    device={device}
                    ticketRules={ticketRules}
                    onEdit={onEdit}
                />
            </div>

            <div className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0 text-2xs text-muted-foreground">
                    <CopyId
                        label="Line ID"
                        value={device.id}
                        className="-ml-1.5"
                    />
                    <p className="tabular-nums">
                        {device.last_message_at
                            ? `Last message ${listTime(device.last_message_at)}`
                            : 'No messages yet'}
                    </p>
                </div>
                <LineAction device={device} state={state} onPair={onPair} />
            </div>
        </motion.li>
    );
}

/** All lines as a table, for when there are many to scan. */
function LineTable({
    devices,
    ticketRules,
    onPair,
    onEdit,
    onRemove,
    onGroups,
}: {
    devices: Device[];
    ticketRules: TicketRuleOption[];
    onPair: (d: Device) => void;
    onEdit: (d: Device) => void;
    onRemove: (d: Device) => void;
    onGroups: (d: Device) => void;
}) {
    const th =
        'px-4 py-2.5 text-left text-2xs font-medium text-muted-foreground';

    return (
        <div className="mt-3 overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[54rem] text-sm">
                <thead className="border-b">
                    <tr>
                        <th className={cn(th, 'pl-5')}>Line</th>
                        <th className={th}>Number or address</th>
                        <th className={cn(th, 'text-right')}>Open chats</th>
                        <th className={cn(th, 'text-right')}>Today</th>
                        <th className={cn(th, 'text-right')}>Last 14 days</th>
                        <th className={th}>Auto-tickets</th>
                        <th className={th}>Last message</th>
                        <th className={th}>
                            <span className="sr-only">Actions</span>
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {devices.map((device) => {
                        const state = lineState(device);
                        const open = device.open_count ?? 0;
                        const { today, fortnight } = traffic(device);
                        const num = (n: number) => (
                            <span
                                className={cn(
                                    'tabular-nums',
                                    n === 0 && 'text-muted-foreground/60',
                                )}
                            >
                                {n}
                            </span>
                        );

                        return (
                            <tr
                                key={device.id}
                                data-line={device.color}
                                className={cn(
                                    'transition-colors hover:bg-foreground/[0.02]',
                                    state === 'down' &&
                                        'bg-destructive/[0.04] hover:bg-destructive/[0.06]',
                                )}
                            >
                                <td className="py-3 pr-4 pl-5 shadow-[inset_3px_0_0_var(--line)]">
                                    <p className="font-semibold">
                                        {device.name}
                                    </p>
                                    <StateText device={device} state={state} />
                                </td>
                                <td className="px-4 py-3">
                                    {device.phone || device.address ? (
                                        <>
                                            <p
                                                className={cn(
                                                    'font-medium tabular-nums',
                                                    state === 'connected'
                                                        ? 'text-(--line)'
                                                        : 'text-foreground/70',
                                                )}
                                            >
                                                {device.address ??
                                                    formatPhone(device.phone)}
                                            </p>
                                            {(device.wa_name ||
                                                device.channel === 'email') && (
                                                <p className="text-xs text-muted-foreground">
                                                    {device.wa_name ?? 'Email'}
                                                </p>
                                            )}
                                        </>
                                    ) : (
                                        <p className="text-xs text-muted-foreground">
                                            {state === 'waiting'
                                                ? 'Waiting for the phone to scan'
                                                : 'No number linked yet'}
                                        </p>
                                    )}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {open > 0 ? (
                                        <Link
                                            href={`/inbox?line=${device.id}`}
                                            className="rounded-md px-1.5 py-0.5 font-medium tabular-nums hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                        >
                                            {open}
                                        </Link>
                                    ) : (
                                        num(0)
                                    )}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {num(today)}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {num(fortnight)}
                                </td>
                                <td className="px-4 py-3">
                                    <div className="flex items-center gap-2">
                                        <AutoTicketToggle
                                            device={device}
                                            ticketRules={ticketRules}
                                            onEdit={() => onEdit(device)}
                                        />
                                        {device.ticket_rule_name && (
                                            <span className="max-w-28 truncate text-xs text-muted-foreground">
                                                {device.ticket_rule_name}
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                                    {device.last_message_at
                                        ? listTime(device.last_message_at)
                                        : '—'}
                                </td>
                                <td className="py-3 pr-3 pl-4">
                                    <div className="flex items-center justify-end gap-1">
                                        <LineAction
                                            device={device}
                                            state={state}
                                            onPair={() => onPair(device)}
                                        />
                                        <LineMenu
                                            device={device}
                                            state={state}
                                            onEdit={() => onEdit(device)}
                                            onRemove={() => onRemove(device)}
                                            onGroups={() => onGroups(device)}
                                            onConnection={() => onPair(device)}
                                        />
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

/** The switchboard lamp: lit in the line's colour while it takes messages. */
function Lamp({ state }: { state: LineState }) {
    return (
        <span
            aria-hidden
            className={cn(
                'size-2 shrink-0 rounded-full',
                state === 'connected' &&
                    'bg-(--line) shadow-[0_0_0_3px_var(--line-soft),0_0_10px_var(--line)]',
                state === 'down' &&
                    'bg-destructive shadow-[0_0_0_3px_color-mix(in_oklab,var(--destructive)_20%,transparent)] motion-safe:animate-pulse',
                state === 'waiting' && 'bg-lamp motion-safe:animate-pulse',
                state === 'unlinked' && 'border-2 border-muted-foreground/40',
            )}
        />
    );
}

function LineMenu({
    device,
    state,
    onEdit,
    onRemove,
    onGroups,
    onConnection,
}: {
    device: Device;
    state: LineState;
    onConnection: () => void;
    onEdit: () => void;
    onRemove: () => void;
    onGroups: () => void;
}) {
    if (!useManager()) {
        return null;
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground"
                    aria-label={`Options for ${device.name}`}
                >
                    <MoreHorizontal />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuItem onSelect={onEdit}>
                    <Pencil /> Rename or recolour
                </DropdownMenuItem>
                {device.channel === 'whatsapp' ? (
                    <DropdownMenuItem
                        onSelect={onGroups}
                        disabled={state !== 'connected'}
                    >
                        <Users /> Groups and their IDs
                    </DropdownMenuItem>
                ) : (
                    <DropdownMenuItem onSelect={onConnection}>
                        <Plug /> Connection
                    </DropdownMenuItem>
                )}
                {device.channel === 'whatsapp' && device.phone && (
                    <DropdownMenuItem
                        onSelect={() =>
                            router.post(
                                `/lines/${device.id}/logout`,
                                {},
                                { preserveScroll: true },
                            )
                        }
                    >
                        <Unlink /> Unlink number
                    </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={onRemove}>
                    <Trash2 /> Remove line
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** The one thing to do next on a line, if anything. */
function LineAction({
    device,
    state,
    onPair,
}: {
    device: Device;
    state: LineState;
    onPair: () => void;
}) {
    const manager = useManager();

    if (state === 'connected') {
        return (
            <Tooltip>
                <TooltipTrigger asChild>
                    <span
                        className="inline-flex size-7 items-center justify-center rounded-full bg-ok/12 text-ok"
                        aria-label="Messages are arriving in the Inbox"
                    >
                        <Check className="size-4" />
                    </span>
                </TooltipTrigger>
                <TooltipContent>
                    Messages are arriving in the Inbox
                </TooltipContent>
            </Tooltip>
        );
    }

    if (!manager) {
        return null;
    }

    if (state === 'down') {
        return (
            <Button size="sm" onClick={onPair}>
                <RefreshCw />{' '}
                {device.channel === 'whatsapp' ? 'Reconnect' : 'Fix connection'}
            </Button>
        );
    }

    if (state === 'waiting') {
        return (
            <Button size="sm" variant="outline" onClick={onPair}>
                <QrCode /> Show QR code
            </Button>
        );
    }

    return (
        <Button size="sm" variant="outline" onClick={onPair}>
            <QrCode /> Link number
        </Button>
    );
}

function AutoTicketToggle({
    device,
    ticketRules,
    onEdit,
}: {
    device: Device;
    ticketRules: TicketRuleOption[];
    onEdit: () => void;
}) {
    const linked = device.ticket_rule_id !== null;
    const on = linked && device.auto_ticket_enabled;
    const manager = useManager();

    const handleClick = () => {
        if (!linked) {
            if (ticketRules.length === 1) {
                router.patch(
                    `/lines/${device.id}/auto-ticket`,
                    {
                        ticket_rule_id: ticketRules[0].id,
                        auto_ticket_enabled: true,
                    },
                    { preserveScroll: true },
                );
            } else {
                onEdit();
            }

            return;
        }

        router.patch(
            `/lines/${device.id}/auto-ticket`,
            { auto_ticket_enabled: !device.auto_ticket_enabled },
            { preserveScroll: true },
        );
    };

    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={
                on
                    ? `Turn off auto-tickets for ${device.name}`
                    : `Turn on auto-tickets for ${device.name}`
            }
            disabled={!manager}
            onClick={handleClick}
            className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                on
                    ? 'border-(--ok)/30 bg-(--ok)/12 text-(--ok)'
                    : 'bg-foreground/[0.04] text-muted-foreground hover:bg-foreground/[0.08] hover:text-foreground',
            )}
        >
            <span
                className={cn(
                    'size-1.5 rounded-full',
                    on ? 'bg-(--ok)' : 'bg-muted-foreground/50',
                )}
            />
            {on ? 'On' : 'Off'}
        </button>
    );
}

function LineForm({
    device,
    colors,
    ticketRules,
    onClose,
}: {
    device: Device | null;
    colors: LineColor[];
    ticketRules: TicketRuleOption[];
    onClose: () => void;
}) {
    const form = useForm({
        name: device?.name ?? '',
        color: device?.color ?? colors[0],
        ticket_rule_id: device?.ticket_rule_id ?? (null as number | null),
        auto_ticket_enabled: device?.auto_ticket_enabled ?? false,
    });

    const kind = kinds.find((k) => k.key === device?.channel);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.patch(`/lines/${device?.id}`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={device !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 lg:top-[6dvh] lg:max-w-xl lg:translate-y-0">
                <form
                    onSubmit={submit}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <NamePlate
                        title="Edit line"
                        description="Change the line's name, colour and auto-tickets."
                        name={form.data.name}
                        color={form.data.color}
                        colors={colors}
                        colorNames={colorNames}
                        error={form.errors.name}
                        onName={(name) => form.setData('name', name)}
                        onColor={(color) => form.setData('color', color)}
                    />

                    {device && (
                        <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-6 py-5">
                            {kind && (
                                <div className="flex items-center gap-3 rounded-xl border p-3">
                                    <kind.icon className="size-5 shrink-0 text-muted-foreground" />
                                    <div className="min-w-0 text-sm">
                                        <p className="font-medium">
                                            {kind.title}
                                        </p>
                                        <p className="truncate text-xs text-muted-foreground tabular-nums">
                                            {device.address ??
                                                (device.phone
                                                    ? formatPhone(device.phone)
                                                    : 'No number linked yet')}
                                        </p>
                                    </div>
                                </div>
                            )}
                            <div className="grid gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="line-ticket-rule">
                                        Auto-ticket rule
                                    </Label>
                                    <Link
                                        href="/settings/auto-tickets"
                                        className="text-xs text-primary hover:underline"
                                    >
                                        Manage rules
                                    </Link>
                                </div>
                                <select
                                    id="line-ticket-rule"
                                    value={form.data.ticket_rule_id ?? ''}
                                    onChange={(e) => {
                                        const next = e.target.value
                                            ? Number(e.target.value)
                                            : null;
                                        form.setData('ticket_rule_id', next);
                                        if (next === null) {
                                            form.setData(
                                                'auto_ticket_enabled',
                                                false,
                                            );
                                        }
                                    }}
                                    className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm"
                                >
                                    <option value="">None</option>
                                    {ticketRules.map((r) => (
                                        <option key={r.id} value={r.id}>
                                            {r.name}
                                            {!r.enabled ? ' (Paused)' : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <label
                                className={cn(
                                    'flex items-center gap-2.5 text-sm',
                                    form.data.ticket_rule_id === null &&
                                        'opacity-50',
                                )}
                            >
                                <Checkbox
                                    checked={form.data.auto_ticket_enabled}
                                    disabled={form.data.ticket_rule_id === null}
                                    onCheckedChange={(v) =>
                                        form.setData(
                                            'auto_ticket_enabled',
                                            Boolean(v),
                                        )
                                    }
                                />
                                <span>Turn on auto-tickets for this line</span>
                            </label>
                        </div>
                    )}

                    <DialogFooter className="flex-row justify-end border-t px-6 py-4">
                        <Button type="button" variant="ghost" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Save
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** Starts pairing, then asks for the status every two seconds until the phone has scanned. */
function PairDialog({
    device,
    onClose,
}: {
    device: Device | null;
    onClose: () => void;
}) {
    const [live, setLive] = useState<DeviceLive | null>(null);
    const [error, setError] = useState<string | null>(null);
    const done = useRef(false);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    const deviceId = device?.id;

    useEffect(() => {
        if (!deviceId) {
            return;
        }

        let stop = false;
        let timer: ReturnType<typeof setTimeout>;
        done.current = false;
        setLive(null);
        setError(null);

        const poll = async () => {
            try {
                const s = await api<DeviceLive>(`/lines/${deviceId}/status`);

                if (stop) {
                    return;
                }

                setLive(s);
                setError(null);

                if (s.status === 'open') {
                    done.current = true;
                    router.reload({ only: ['devices'] });
                    timer = setTimeout(() => closeRef.current(), 1800);

                    return;
                }
            } catch (e) {
                if (!stop) {
                    setError((e as Error).message);
                }
            }

            timer = setTimeout(poll, 2000);
        };

        api<DeviceLive>(`/lines/${deviceId}/link`, 'POST')
            .then((s) => {
                if (!stop) {
                    setLive(s);
                }
            })
            .catch((e: Error) => !stop && setError(e.message))
            .finally(() => {
                if (!stop) {
                    timer = setTimeout(poll, 1200);
                }
            });

        return () => {
            stop = true;
            clearTimeout(timer);
        };
    }, [deviceId]);

    const close = () => {
        if (!done.current) {
            router.reload({ only: ['devices'] });
        }

        onClose();
    };

    const status = live?.status;

    return (
        <Dialog open={device !== null} onOpenChange={(o) => !o && close()}>
            <DialogContent className="lg:max-w-[26rem]">
                {device && (
                    <div data-line={device.color} className="grid gap-5">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <LineDot color={device.color} />
                                {device.name}
                            </DialogTitle>
                            <DialogDescription>
                                On the phone, open WhatsApp and go to Settings ›
                                Linked devices › Link a device, then point the
                                camera at this code.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="relative mx-auto grid aspect-square w-full max-w-[17rem] place-items-center overflow-hidden rounded-2xl bg-white p-3 shadow-[inset_0_0_0_1px_rgb(16_24_36/0.08)]">
                            {status === 'open' ? (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={{ duration: 0.25, ease }}
                                    className="grid place-items-center gap-3 text-center text-[#16202c]"
                                >
                                    <span className="relative grid size-14 place-items-center">
                                        <motion.span
                                            initial={{
                                                scale: 0.6,
                                                opacity: 0.6,
                                            }}
                                            animate={{ scale: 1.9, opacity: 0 }}
                                            transition={{
                                                duration: 0.9,
                                                ease: 'easeOut',
                                            }}
                                            className="absolute inset-0 rounded-full bg-(--line)"
                                        />
                                        <motion.span
                                            initial={{ scale: 0 }}
                                            animate={{ scale: 1 }}
                                            transition={{
                                                type: 'spring',
                                                stiffness: 500,
                                                damping: 18,
                                            }}
                                            className="relative grid size-14 place-items-center rounded-full bg-(--line) text-white"
                                        >
                                            <Check className="size-7" />
                                        </motion.span>
                                    </span>
                                    <p className="font-semibold">Linked</p>
                                    <p className="text-sm tabular-nums opacity-70">
                                        {formatPhone(live?.phone)}
                                    </p>
                                </motion.div>
                            ) : live?.qr ? (
                                <motion.img
                                    key={live.qr}
                                    initial={{
                                        opacity: 0.2,
                                        filter: 'blur(4px)',
                                    }}
                                    animate={{
                                        opacity: 1,
                                        filter: 'blur(0px)',
                                    }}
                                    transition={{ duration: 0.3 }}
                                    src={live.qr}
                                    alt="QR code to link this number"
                                    className="size-full [image-rendering:pixelated]"
                                />
                            ) : (
                                <div className="grid place-items-center gap-3 text-sm text-[#5a6576]">
                                    <RefreshCw className="size-5 animate-spin" />
                                    {status === 'reconnecting' ||
                                    status === 'connecting'
                                        ? 'Connecting to WhatsApp…'
                                        : 'Preparing the code…'}
                                </div>
                            )}
                        </div>

                        <p
                            className={cn(
                                'text-center text-sm',
                                error
                                    ? 'text-destructive'
                                    : 'text-muted-foreground',
                            )}
                            aria-live="polite"
                        >
                            {error ??
                                (status === 'open'
                                    ? 'Messages to this number now arrive in the Inbox.'
                                    : 'The code changes every 20 seconds; this screen keeps up on its own.')}
                        </p>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

function RemoveDialog({
    device,
    onClose,
}: {
    device: Device | null;
    onClose: () => void;
}) {
    const [busy, setBusy] = useState(false);

    return (
        <Dialog open={device !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="lg:max-w-md">
                <DialogHeader>
                    <DialogTitle>Remove {device?.name}?</DialogTitle>
                    <DialogDescription>
                        {device?.channel === 'email'
                            ? "The mailbox is disconnected and all of its chats are deleted from Sahut. The emails in the mailbox stay as they are. This can't be undone."
                            : "The number is unlinked and all of its conversations are deleted from Sahut. Messages on the phone stay as they are. This can't be undone."}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="ghost" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        variant="destructive"
                        disabled={busy}
                        onClick={() =>
                            device &&
                            router.delete(`/lines/${device.id}`, {
                                onStart: () => setBusy(true),
                                onFinish: () => {
                                    setBusy(false);
                                    onClose();
                                },
                            })
                        }
                    >
                        Remove line
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

type LineGroup = {
    id: string;
    name: string | null;
    members: number | null;
    only_admins_can_send: boolean;
    conversation_id: number | null;
};

/** The WhatsApp groups a line is in, with the ids automations send to. */
function GroupsDialog({
    device,
    onClose,
}: {
    device: Device | null;
    onClose: () => void;
}) {
    const [groups, setGroups] = useState<LineGroup[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const deviceId = device?.id;

    useEffect(() => {
        if (!deviceId) {
            return;
        }

        let stop = false;
        setGroups(null);
        setError(null);
        setQuery('');
        api<{ groups: LineGroup[] }>(`/lines/${deviceId}/groups`)
            .then((r) => !stop && setGroups(r.groups))
            .catch((e: Error) => !stop && setError(e.message));

        return () => {
            stop = true;
        };
    }, [deviceId]);

    const shown = (groups ?? []).filter((g) =>
        `${g.name ?? ''} ${g.id}`.toLowerCase().includes(query.toLowerCase()),
    );

    return (
        <Dialog open={device !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="lg:max-w-lg">
                {device && (
                    <div data-line={device.color} className="grid gap-4">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <LineDot color={device.color} />
                                Groups on {device.name}
                            </DialogTitle>
                            <DialogDescription>
                                Copy a group ID into your automation tool's
                                Sahut node (Send to a number) to post in that
                                group. Line ID{' '}
                                <span className="font-mono">{device.id}</span>{' '}
                                goes in From Line ID.
                            </DialogDescription>
                        </DialogHeader>

                        {groups && groups.length > 6 && (
                            <Input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search groups"
                                aria-label="Search groups"
                            />
                        )}

                        <div className="-mx-2 max-h-[min(26rem,60vh)] overflow-y-auto">
                            {error ? (
                                <p
                                    role="alert"
                                    className="px-2 py-6 text-center text-sm text-destructive"
                                >
                                    {error}
                                </p>
                            ) : groups === null ? (
                                <p className="flex items-center justify-center gap-2 px-2 py-8 text-sm text-muted-foreground">
                                    <RefreshCw className="size-4 animate-spin" />
                                    Asking WhatsApp for this line's groups…
                                </p>
                            ) : shown.length === 0 ? (
                                <p className="px-2 py-8 text-center text-sm text-muted-foreground">
                                    {groups.length === 0
                                        ? 'This number is not in any group.'
                                        : 'No group matches.'}
                                </p>
                            ) : (
                                <ul className="grid gap-0.5">
                                    {shown.map((g) => (
                                        <li
                                            key={g.id}
                                            className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-foreground/[0.03]"
                                        >
                                            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-(--line-soft) text-(--line)">
                                                <Users className="size-4" />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className="flex items-center gap-2 text-sm font-medium">
                                                    <span className="truncate">
                                                        {g.name ??
                                                            'Unnamed group'}
                                                    </span>
                                                    {g.members !== null && (
                                                        <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
                                                            {g.members}{' '}
                                                            {g.members === 1
                                                                ? 'member'
                                                                : 'members'}
                                                        </span>
                                                    )}
                                                </p>
                                                <CopyId
                                                    label="Group ID"
                                                    value={g.id}
                                                    className="-ml-1.5"
                                                />
                                                {g.only_admins_can_send && (
                                                    <p className="text-xs text-muted-foreground">
                                                        Only admins can post
                                                        here.
                                                    </p>
                                                )}
                                            </div>
                                            {g.conversation_id && (
                                                <Button
                                                    asChild
                                                    size="sm"
                                                    variant="ghost"
                                                    className="shrink-0"
                                                >
                                                    <Link
                                                        href={`/inbox/${g.conversation_id}`}
                                                    >
                                                        Open chat
                                                    </Link>
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

/** Joins phrases the way people say them: "a, b and c". */
function spoken(parts: string[]): string {
    return parts.length < 2
        ? (parts[0] ?? '')
        : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The state of the switchboard in one sentence, and the three things around it. */
function Summary({
    devices,
    alerts,
}: {
    devices: Device[];
    alerts: AlertSummary;
}) {
    const manager = useManager();

    if (devices.length === 0) {
        return null;
    }

    const states = devices.map(lineState);
    const count = (s: LineState) => states.filter((x) => x === s).length;
    const n = devices.length;
    const connected = count('connected');
    const plural = (k: number, one: string, many: string) =>
        `${k} ${k === 1 ? one : many}`;

    const headline =
        connected === n
            ? n === 1
                ? 'Your line is taking messages.'
                : `All ${n} lines are taking messages.`
            : connected === 0
              ? n === 1
                  ? 'Your line is not taking messages.'
                  : 'No line is taking messages.'
              : `${connected} of ${n} lines ${connected === 1 ? 'is' : 'are'} taking messages.`;

    const rest = spoken(
        [
            count('down') > 0 && plural(count('down'), 'is down', 'are down'),
            count('waiting') > 0 &&
                plural(
                    count('waiting'),
                    'is waiting for a scan',
                    'are waiting for a scan',
                ),
            count('unlinked') > 0 &&
                plural(
                    count('unlinked'),
                    "isn't linked yet",
                    "aren't linked yet",
                ),
        ].filter(Boolean) as string[],
    );

    const openTotal = devices.reduce((k, d) => k + (d.open_count ?? 0), 0);
    const today = devices
        .map((d) => dailyActivity(d.activity).at(-1)!)
        .reduce(
            (t, d) => ({
                received: t.received + d.received,
                sent: t.sent + d.sent,
            }),
            { received: 0, sent: 0 },
        );

    const routes = [
        alerts.it_whatsapp &&
            (alerts.it_whatsapp.includes('@')
                ? 'a WhatsApp group'
                : formatPhone(alerts.it_whatsapp)),
        alerts.telegram && 'Telegram',
    ].filter(Boolean) as string[];

    const fact =
        'inline-flex items-center gap-2 rounded-md text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

    return (
        <section className="mt-3">
            <p className="max-w-4xl text-2xl leading-tight font-semibold tracking-tight text-pretty md:text-[1.75rem]">
                {headline}
                {rest && (
                    <span className="text-muted-foreground">
                        {' '}
                        {rest.charAt(0).toUpperCase() + rest.slice(1)}.
                    </span>
                )}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-x-7 gap-y-2">
                <Link href="/inbox" className={cn(fact, 'hover:underline')}>
                    <MessagesSquare className="size-4 text-muted-foreground" />
                    <span className="tabular-nums">
                        {plural(openTotal, 'open chat', 'open chats')}
                    </span>
                </Link>
                <span className={fact}>
                    <Inbox className="size-4 text-muted-foreground" />
                    <span className="tabular-nums">
                        {plural(
                            today.received + today.sent,
                            'message today',
                            'messages today',
                        )}
                    </span>
                    {today.received + today.sent > 0 && (
                        <span className="text-muted-foreground tabular-nums">
                            ({today.received} received, {today.sent} sent)
                        </span>
                    )}
                </span>
                {manager && (
                    <Link
                        href="/settings/alerts"
                        className={cn(
                            fact,
                            'hover:underline',
                            routes.length === 0 && 'text-destructive',
                        )}
                    >
                        {routes.length > 0 ? (
                            <>
                                <BellRing className="size-4 text-muted-foreground" />
                                Drop alerts go to {routes.join(' and ')} after{' '}
                                {alerts.grace_minutes} min
                            </>
                        ) : (
                            <>
                                <TriangleAlert className="size-4" />
                                Nobody is alerted when a line drops. Set up
                                alerts
                            </>
                        )}
                    </Link>
                )}
            </div>
        </section>
    );
}
