import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    BellOff,
    Check,
    ChevronRight,
    Plus,
    RefreshCw,
    Users,
    WifiOff,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { CopyId } from '@/components/chat/copy-id';
import { LineDot } from '@/components/chat/line';
import { LineDetails, LineList } from '@/components/lines/line-list';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, formatPhone } from '@/lib/chat';
import { useManager } from '@/hooks/use-manager';
import { lineState } from '@/lib/lines';
import type { LineState } from '@/lib/lines';
import { cn } from '@/lib/utils';
import type { AlertSummary, Device, DeviceLive, LineColor } from '@/types/chat';
import { t, tn } from '@/lib/i18n';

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
    cobalt: t('Cobalt'),
    teal: t('Teal'),
    plum: t('Plum'),
    ember: t('Ember'),
    moss: t('Moss'),
    rose: t('Rose'),
    lagoon: t('Lagoon'),
    saffron: t('Saffron'),
};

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
    const [openId, setOpenId] = useState<number | null>(null);
    const [editing, setEditing] = useState<Device | null>(null);
    const [pairing, setPairing] = useState<Device | null>(null);
    const [removing, setRemoving] = useState<Device | null>(null);
    const [grouping, setGrouping] = useState<Device | null>(null);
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
    // Its details close as the next panel opens.
    const opened = devices.find((d) => d.id === openId) ?? null;
    const then = (next: (d: Device) => void) => () => {
        setOpenId(null);

        if (opened) {
            next(opened);
        }
    };
    const manager = useManager();
    const add = manager ? (
        <Button onClick={() => setConnecting('new')}>
            <Plus />
            {t('Add line')}
        </Button>
    ) : null;

    const nextColor =
        colors.find((c) => !devices.some((d) => d.color === c)) ?? colors[0];
    const sorted = [...devices].sort(
        (a, b) => urgency[lineState(a)] - urgency[lineState(b)] || a.id - b.id,
    );

    return (
        <>
            <Head title={t('Lines')} />

            <div>
                {devices.length > 0 && (
                    <div className="absolute top-0 right-0">{add}</div>
                )}

                <Summary devices={devices} alerts={alerts} />

                {gatewayError && (
                    <div
                        role="alert"
                        className="mt-3 flex items-start gap-3 rounded-2xl border bg-card p-4 text-[0.9375rem]"
                    >
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive">
                            <WifiOff className="size-5" />
                        </span>
                        <div>
                            <p className="font-medium">
                                {t("Couldn't reach the WhatsApp gateway.")}
                            </p>
                            <p className="text-muted-foreground">
                                {gatewayError.replace(
                                    /^Could not reach the WhatsApp Gateway\.\s*/i,
                                    '',
                                )}{' '}
                                {t(
                                    'The statuses below are the last ones known.',
                                )}
                            </p>
                        </div>
                    </div>
                )}

                {devices.length === 0 ? (
                    <EmptyLines add={add} />
                ) : (
                    <LineList
                        devices={sorted}
                        onOpen={(d) => setOpenId(d.id)}
                        onConnect={reconnect}
                    />
                )}
            </div>

            <LineDetails
                device={opened}
                rules={ticketRules}
                onClose={() => setOpenId(null)}
                onConnect={then(reconnect)}
                onEdit={then(setEditing)}
                onGroups={then(setGrouping)}
                onRemove={then(setRemoving)}
            />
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
            <h2 className="mt-5 text-lg font-semibold">
                {t('Add your first line')}
            </h2>
            <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
                {t(
                    'Link a WhatsApp number or connect a mailbox, and its messages arrive in the Inbox.',
                )}
            </p>
            <div className="mt-6">{add}</div>
        </div>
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
                        title={t('Edit line')}
                        description={t(
                            "Change the line's name, colour and auto-tickets.",
                        )}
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
                                                    : t(
                                                          'No number linked yet',
                                                      ))}
                                        </p>
                                    </div>
                                </div>
                            )}
                            <div className="grid gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="line-ticket-rule">
                                        {t('Auto-ticket rule')}
                                    </Label>
                                    <Link
                                        href="/settings/auto-tickets"
                                        className="text-xs text-primary hover:underline"
                                    >
                                        {t('Manage rules')}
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
                                    <option value="">{t('None')}</option>
                                    {ticketRules.map((r) => (
                                        <option key={r.id} value={r.id}>
                                            {r.name}
                                            {!r.enabled
                                                ? ` (${t('Paused')})`
                                                : ''}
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
                                <span>
                                    {t('Turn on auto-tickets for this line')}
                                </span>
                            </label>
                        </div>
                    )}

                    <DialogFooter className="flex-row justify-end border-t px-6 py-4">
                        <Button type="button" variant="ghost" onClick={onClose}>
                            {t('Cancel')}
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {t('Save')}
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
                                {t(
                                    'On the phone, open WhatsApp and go to Settings › Linked devices › Link a device, then point the camera at this code.',
                                )}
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
                                    <p className="font-semibold">
                                        {t('Linked')}
                                    </p>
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
                                    alt={t('QR code to link this number')}
                                    className="size-full [image-rendering:pixelated]"
                                />
                            ) : (
                                <div className="grid place-items-center gap-3 text-sm text-[#5a6576]">
                                    <RefreshCw className="size-5 animate-spin" />
                                    {status === 'reconnecting' ||
                                    status === 'connecting'
                                        ? t('Connecting to WhatsApp…')
                                        : t('Preparing the code…')}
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
                                    ? t(
                                          'Messages to this number now arrive in the Inbox.',
                                      )
                                    : t(
                                          'The code changes every 20 seconds; this screen keeps up on its own.',
                                      ))}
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
                    <DialogTitle>
                        {t('Remove :name?', { name: device?.name })}
                    </DialogTitle>
                    <DialogDescription>
                        {device?.channel === 'email'
                            ? t(
                                  "The mailbox is disconnected and all of its chats are deleted from Sahut. The emails in the mailbox stay as they are. This can't be undone.",
                              )
                            : t(
                                  "The number is unlinked and all of its conversations are deleted from Sahut. Messages on the phone stay as they are. This can't be undone.",
                              )}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="ghost" onClick={onClose}>
                        {t('Cancel')}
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
                        {t('Remove line')}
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
                                {t('Groups on :name', { name: device.name })}
                            </DialogTitle>
                            <DialogDescription>
                                {t(
                                    'To post in a group from your automation tool, send to the group ID, from line ID :id.',
                                    { id: device.id },
                                )}
                            </DialogDescription>
                        </DialogHeader>

                        {groups && groups.length > 6 && (
                            <Input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={t('Search groups')}
                                aria-label={t('Search groups')}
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
                                    {t(
                                        "Asking WhatsApp for this line's groups…",
                                    )}
                                </p>
                            ) : shown.length === 0 ? (
                                <p className="px-2 py-8 text-center text-sm text-muted-foreground">
                                    {groups.length === 0
                                        ? t('This number is not in any group.')
                                        : t('No group matches.')}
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
                                                            t('Unnamed group')}
                                                    </span>
                                                    {g.members !== null && (
                                                        <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
                                                            {tn(
                                                                g.members,
                                                                ':count member',
                                                                ':count members',
                                                            )}
                                                        </span>
                                                    )}
                                                </p>
                                                <CopyId
                                                    label={t('Group ID')}
                                                    value={g.id}
                                                    className="-ml-1.5"
                                                />
                                                {g.only_admins_can_send && (
                                                    <p className="text-xs text-muted-foreground">
                                                        {t(
                                                            'Only admins can post here.',
                                                        )}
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
                                                        {t('Open chat')}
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
        : `${parts.slice(0, -1).join(', ')} ${t('and')} ${parts[parts.length - 1]}`;
}

/** The state of every line in one sentence, and the three things around it. */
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

    const headline =
        connected === n
            ? n === 1
                ? t('Your line is taking messages.')
                : t('All :n lines are taking messages.', { n })
            : connected === 0
              ? n === 1
                  ? t('Your line is not taking messages.')
                  : t('No line is taking messages.')
              : tn(
                    connected,
                    ':count of :n lines is taking messages.',
                    ':count of :n lines are taking messages.',
                    { n },
                );

    const rest = spoken(
        [
            count('down') > 0 &&
                tn(count('down'), ':count is down', ':count are down'),
            count('waiting') > 0 &&
                tn(
                    count('waiting'),
                    ':count is waiting for a scan',
                    ':count are waiting for a scan',
                ),
            count('unlinked') > 0 &&
                tn(
                    count('unlinked'),
                    ':count is not linked yet',
                    ':count are not linked yet',
                ),
        ].filter(Boolean) as string[],
    );

    const routes = [
        alerts.it_whatsapp &&
            (alerts.it_whatsapp.includes('@')
                ? t('a WhatsApp group')
                : formatPhone(alerts.it_whatsapp)),
        alerts.telegram && t('Telegram'),
    ].filter(Boolean) as string[];

    return (
        <section className="mt-1">
            <p className="max-w-4xl text-[0.9375rem] text-pretty">
                {headline}
                {rest && (
                    <span className="text-muted-foreground">
                        {' '}
                        {rest.charAt(0).toUpperCase() + rest.slice(1)}.
                    </span>
                )}
            </p>

            {manager &&
                (routes.length > 0 ? (
                    <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                        {t('Drop alerts go to :places after :count min', {
                            places: spoken(routes),
                            count: alerts.grace_minutes,
                        })}
                    </p>
                ) : (
                    <Link
                        href="/settings/system"
                        className="mt-4 flex items-center gap-3 rounded-2xl border bg-card p-4 text-[0.9375rem] font-medium transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-lamp/20 text-foreground">
                            <BellOff className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                            {t(
                                'Nobody is alerted when a line drops. Set up alerts',
                            )}
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                ))}
        </section>
    );
}
