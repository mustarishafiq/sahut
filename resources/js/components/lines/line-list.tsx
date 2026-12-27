import { Link, router } from '@inertiajs/react';
import {
    ChevronRight,
    Mail,
    MessageCircle,
    Pencil,
    Plug,
    QrCode,
    RefreshCw,
    Trash2,
    Unlink,
    Users,
} from 'lucide-react';
import { CopyId } from '@/components/chat/copy-id';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useManager } from '@/hooks/use-manager';
import { dailyActivity, duration, formatPhone, listTime } from '@/lib/chat';
import { t, tn } from '@/lib/i18n';
import { lineState } from '@/lib/lines';
import type { LineState } from '@/lib/lines';
import { cn } from '@/lib/utils';
import type { Device } from '@/types/chat';

const stateWords: Record<LineState, string> = {
    connected: t('Connected'),
    down: t('Disconnected'),
    waiting: t('Waiting for scan'),
    unlinked: t('Not linked'),
};

/** "Connected", or "Disconnected for 9 hr". */
function StateText({ device }: { device: Device }) {
    const state = lineState(device);

    return (
        <span
            className={cn(
                'text-sm font-medium tabular-nums',
                state === 'connected' && 'text-ok',
                state === 'down' && 'text-destructive',
                (state === 'waiting' || state === 'unlinked') &&
                    'text-muted-foreground',
            )}
        >
            {stateWords[state]}
            {state === 'down' &&
                device.offline_since &&
                t(' for :time', { time: duration(device.offline_since) })}
        </span>
    );
}

/** What kind of line, in its own colour. */
function LineSign({ device }: { device: Device }) {
    const Icon = device.channel === 'email' ? Mail : MessageCircle;

    return (
        <span
            aria-hidden
            data-line={device.color}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-(--line-soft) text-(--line)"
        >
            <Icon className="size-5.5" strokeWidth={1.9} />
        </span>
    );
}

function address(device: Device): string {
    return (
        device.address ??
        (device.phone ? formatPhone(device.phone) : t('No number linked yet'))
    );
}

/** The one thing to do next on a line that is not connected. */
function LineAction({
    device,
    onConnect,
    className,
}: {
    device: Device;
    onConnect: () => void;
    className?: string;
}) {
    const state = lineState(device);

    if (!useManager() || state === 'connected') {
        return null;
    }

    return (
        <Button
            variant={state === 'down' ? 'default' : 'outline'}
            className={cn('h-10', className)}
            onClick={onConnect}
        >
            {state === 'down' ? <RefreshCw /> : <QrCode />}
            {state === 'waiting'
                ? t('Show QR code')
                : state === 'unlinked'
                  ? t('Link number')
                  : device.channel === 'whatsapp'
                    ? t('Reconnect')
                    : t('Fix connection')}
        </Button>
    );
}

/** Every line, one row each; a row opens its details. */
export function LineList({
    devices,
    onOpen,
    onConnect,
}: {
    devices: Device[];
    onOpen: (device: Device) => void;
    onConnect: (device: Device) => void;
}) {
    return (
        <ul className="mt-6 divide-y overflow-hidden rounded-2xl border bg-card">
            {devices.map((device) => (
                <li
                    key={device.id}
                    className="relative flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3.5 transition-colors hover:bg-foreground/[0.025] sm:flex-nowrap sm:px-5"
                >
                    <LineSign device={device} />
                    <div className="min-w-0 flex-1">
                        <button
                            type="button"
                            onClick={() => onOpen(device)}
                            className="block max-w-full truncate text-left text-base leading-snug font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                        >
                            {device.name}
                        </button>
                        <p className="truncate text-[0.9375rem] text-muted-foreground tabular-nums">
                            {address(device)}
                        </p>
                        <StateText device={device} />
                    </div>
                    {lineState(device) === 'connected' && (
                        <span className="shrink-0 text-sm text-muted-foreground tabular-nums max-sm:hidden">
                            {tn(
                                device.open_count ?? 0,
                                ':count open chat',
                                ':count open chats',
                            )}
                        </span>
                    )}
                    <LineAction
                        device={device}
                        onConnect={() => onConnect(device)}
                        className="relative z-10 max-sm:order-last max-sm:ml-15 max-sm:w-[calc(100%-3.75rem)]"
                    />
                    <ChevronRight
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                    />
                </li>
            ))}
        </ul>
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

/** Everything about one line, and what can be done with it: a panel on phones and tablets. */
export function LineDetails({
    device,
    rules,
    onClose,
    onConnect,
    onEdit,
    onGroups,
    onRemove,
}: {
    device: Device | null;
    rules: { id: number; name: string }[];
    onClose: () => void;
    onConnect: () => void;
    onEdit: () => void;
    onGroups: () => void;
    onRemove: () => void;
}) {
    return (
        <Dialog open={device !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="gap-0 lg:max-w-md">
                {device && (
                    <Details
                        device={device}
                        rules={rules}
                        onConnect={onConnect}
                        onEdit={onEdit}
                        onGroups={onGroups}
                        onRemove={onRemove}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function Details({
    device,
    rules,
    onConnect,
    onEdit,
    onGroups,
    onRemove,
}: {
    device: Device;
    rules: { id: number; name: string }[];
    onConnect: () => void;
    onEdit: () => void;
    onGroups: () => void;
    onRemove: () => void;
}) {
    const manager = useManager();
    const state = lineState(device);
    const { today, fortnight } = traffic(device);
    const open = device.open_count ?? 0;
    const kind =
        device.channel === 'email'
            ? t('Email')
            : device.channel === 'whatsapp_cloud'
              ? t('Official WhatsApp')
              : t('WhatsApp by QR code');

    return (
        <>
            <div className="flex items-center gap-3 pr-8 text-left">
                <LineSign device={device} />
                <div className="min-w-0">
                    <DialogTitle className="truncate leading-snug">
                        {device.name}
                    </DialogTitle>
                    <DialogDescription className="truncate text-[0.9375rem] tabular-nums">
                        {address(device)}
                    </DialogDescription>
                    <StateText device={device} />
                </div>
            </div>

            {state === 'down' && device.last_error && (
                <p className="mt-4 rounded-xl bg-destructive/[0.07] px-3.5 py-3 text-[0.9375rem] break-words">
                    {device.last_error}
                </p>
            )}
            <LineAction
                device={device}
                onConnect={onConnect}
                className="mt-4 h-12 w-full lg:h-10"
            />

            <dl className="mt-5 grid grid-cols-3 gap-3">
                {(
                    [
                        [open, t('Open chats')],
                        [today, t('Messages today')],
                        [fortnight, t('Last 14 days')],
                    ] as const
                ).map(([count, what]) => (
                    <div
                        key={what}
                        className="flex flex-col-reverse justify-end"
                    >
                        <dt className="text-sm leading-snug text-muted-foreground">
                            {what}
                        </dt>
                        <dd className="text-2xl font-semibold tracking-tight tabular-nums">
                            {count}
                        </dd>
                    </div>
                ))}
            </dl>

            <dl className="mt-5 divide-y border-y text-[0.9375rem]">
                <Fact label={t('Kind')}>
                    {[kind, device.wa_name].filter(Boolean).join(', ')}
                </Fact>
                <Fact label={t('Last message')}>
                    {device.last_message_at
                        ? listTime(device.last_message_at)
                        : t('No messages yet')}
                </Fact>
                <Fact label={t('Auto-tickets')}>
                    <span className="flex min-w-0 items-center justify-end gap-2.5">
                        {device.ticket_rule_name && (
                            <span className="truncate text-muted-foreground">
                                {device.ticket_rule_name}
                            </span>
                        )}
                        <AutoTicketSwitch
                            device={device}
                            rules={rules}
                            onEdit={onEdit}
                        />
                    </span>
                </Fact>
                <Fact label={t('Line ID')}>
                    <CopyId
                        label={t('Line ID')}
                        bare
                        value={device.id}
                        className="px-0 text-[0.9375rem]"
                    />
                </Fact>
            </dl>

            <div className="-mx-3 mt-3 grid">
                {open > 0 && (
                    <Link href={`/inbox?line=${device.id}`} className={action}>
                        <MessageCircle />
                        {t('See its chats')}
                    </Link>
                )}
                {manager && (
                    <>
                        <button
                            type="button"
                            className={action}
                            onClick={onEdit}
                        >
                            <Pencil />
                            {t('Rename or recolour')}
                        </button>
                        {device.channel === 'whatsapp' ? (
                            state === 'connected' && (
                                <button
                                    type="button"
                                    className={action}
                                    onClick={onGroups}
                                >
                                    <Users />
                                    {t('Groups and their IDs')}
                                </button>
                            )
                        ) : (
                            <button
                                type="button"
                                className={action}
                                onClick={onConnect}
                            >
                                <Plug />
                                {t('Connection')}
                            </button>
                        )}
                        {device.channel === 'whatsapp' && device.phone && (
                            <button
                                type="button"
                                className={action}
                                onClick={() =>
                                    router.post(
                                        `/lines/${device.id}/logout`,
                                        {},
                                        { preserveScroll: true },
                                    )
                                }
                            >
                                <Unlink />
                                {t('Unlink number')}
                            </button>
                        )}
                        <button
                            type="button"
                            className={cn(
                                action,
                                'text-destructive [&_svg]:text-destructive',
                            )}
                            onClick={onRemove}
                        >
                            <Trash2 />
                            {t('Remove line')}
                        </button>
                    </>
                )}
            </div>
        </>
    );
}

const action =
    'flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] font-medium transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:h-10 [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground';

function Fact({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex min-h-12 items-center justify-between gap-4 py-1.5">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right break-words">{children}</dd>
        </div>
    );
}

/** Without a rule yet, the only one is taken; with several, the form asks which. */
function AutoTicketSwitch({
    device,
    rules,
    onEdit,
}: {
    device: Device;
    rules: { id: number }[];
    onEdit: () => void;
}) {
    const linked = device.ticket_rule_id !== null;
    const on = linked && device.auto_ticket_enabled;
    const manager = useManager();

    const flip = () => {
        if (!linked && rules.length !== 1) {
            onEdit();

            return;
        }

        router.patch(
            `/lines/${device.id}/auto-ticket`,
            linked
                ? { auto_ticket_enabled: !device.auto_ticket_enabled }
                : { ticket_rule_id: rules[0].id, auto_ticket_enabled: true },
            { preserveScroll: true, preserveState: true },
        );
    };

    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={
                on
                    ? t('Turn off auto-tickets for :name', {
                          name: device.name,
                      })
                    : t('Turn on auto-tickets for :name', { name: device.name })
            }
            disabled={!manager}
            onClick={flip}
            className={cn(
                'relative h-7 w-12 shrink-0 rounded-full transition-colors after:absolute after:-inset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60',
                on ? 'bg-primary' : 'bg-foreground/20',
            )}
        >
            <span
                className={cn(
                    'absolute top-1 left-1 size-5 rounded-full bg-white shadow-sm transition-transform dark:bg-card',
                    on && 'translate-x-5',
                )}
            />
        </button>
    );
}
