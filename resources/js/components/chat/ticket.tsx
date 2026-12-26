import { router, useForm } from '@inertiajs/react';
import {
    ArrowDown,
    ChevronDown,
    ChevronsUp,
    ChevronUp,
    CircleCheck,
    CircleDot,
    Clock,
    Equal,
    RotateCcw,
    Ticket as TicketIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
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
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { listTime } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type {
    Ticket,
    TicketChip as Chip,
    TicketPriority,
    TicketStatus,
} from '@/types/chat';
import { t } from '@/lib/i18n';

export type TicketTypes = Record<string, string>;

export const STATUS: Record<
    TicketStatus,
    { label: string; icon: LucideIcon; className: string }
> = {
    open: { label: t('Open'), icon: CircleDot, className: 'text-foreground' },
    waiting: {
        label: t('Waiting'),
        icon: Clock,
        className: 'text-muted-foreground',
    },
    resolved: {
        label: t('Resolved'),
        icon: CircleCheck,
        className: 'text-muted-foreground',
    },
};

/** What each status means, for menus. */
const STATUS_HINT: Record<TicketStatus, string> = {
    open: t('The team is on it'),
    waiting: t('Waiting on the customer. Back to Open when they reply.'),
    resolved: t('Done. The chat is marked done too.'),
};

export const PRIORITY: Record<
    TicketPriority,
    { label: string; icon: LucideIcon; className: string }
> = {
    urgent: {
        label: t('Urgent'),
        icon: ChevronsUp,
        className: 'bg-destructive text-white',
    },
    high: {
        label: t('High'),
        icon: ChevronUp,
        className: 'bg-destructive/12 text-destructive',
    },
    normal: {
        label: t('Normal'),
        icon: Equal,
        className: 'bg-foreground/[0.06] text-muted-foreground',
    },
    low: {
        label: t('Low'),
        icon: ArrowDown,
        className: 'bg-foreground/[0.04] text-muted-foreground',
    },
};

const PRIORITIES: TicketPriority[] = ['low', 'normal', 'high', 'urgent'];

const options = { preserveScroll: true, preserveState: true };

/** "#12", with its status icon. */
export function TicketNumber({
    ticket,
    className,
}: {
    ticket: Chip;
    className?: string;
}) {
    const s = STATUS[ticket.status];

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 font-medium tabular-nums',
                s.className,
                className,
            )}
        >
            <s.icon className="size-3.5" aria-label={s.label} />#{ticket.id}
        </span>
    );
}

export function PriorityBadge({
    priority,
    className,
}: {
    priority: TicketPriority;
    className?: string;
}) {
    const p = PRIORITY[priority];

    return (
        <span
            className={cn(
                'inline-flex items-center gap-0.5 rounded-full py-px pr-1.5 pl-1 text-2xs font-medium',
                p.className,
                className,
            )}
        >
            <p.icon className="size-3" />
            {p.label}
        </span>
    );
}

/** The small ticket mark on a list row: number, and priority when it is high or urgent. */
export function TicketMark({ ticket }: { ticket: Chip }) {
    return (
        <span className="inline-flex shrink-0 items-center gap-1 text-2xs">
            <TicketNumber ticket={ticket} />
            {(ticket.priority === 'urgent' || ticket.priority === 'high') && (
                <PriorityBadge priority={ticket.priority} />
            )}
        </span>
    );
}

/** Change a ticket's priority; the trigger is the child. */
export function PriorityMenu({
    value,
    onChange,
    children,
}: {
    value: TicketPriority;
    onChange: (priority: TicketPriority) => void;
    children: React.ReactNode;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    {t('Priority')}
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                    value={value}
                    onValueChange={(v) => onChange(v as TicketPriority)}
                >
                    {PRIORITIES.map((p) => (
                        <DropdownMenuRadioItem key={p} value={p}>
                            <PriorityBadge priority={p} />
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** Change a ticket's status, each with what it means; the trigger is the child. */
export function StatusMenu({
    value,
    onChange,
    children,
}: {
    value: TicketStatus;
    onChange: (status: TicketStatus) => void;
    children: React.ReactNode;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuRadioGroup
                    value={value}
                    onValueChange={(v) => onChange(v as TicketStatus)}
                >
                    {(Object.keys(STATUS) as TicketStatus[]).map((s) => {
                        const Icon = STATUS[s].icon;

                        return (
                            <DropdownMenuRadioItem
                                key={s}
                                value={s}
                                className="items-start"
                            >
                                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                <span>
                                    <span className="block font-medium">
                                        {STATUS[s].label}
                                    </span>
                                    <span className="block text-xs text-muted-foreground">
                                        {STATUS_HINT[s]}
                                    </span>
                                </span>
                            </DropdownMenuRadioItem>
                        );
                    })}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** The strip under a chat's header for the ticket being worked on. */
export function TicketBar({
    ticket,
    types,
    only,
}: {
    ticket: Ticket;
    types: TicketTypes;
    only: string[];
}) {
    const patch = (
        data: Partial<Pick<Ticket, 'status' | 'priority' | 'type'>>,
    ) => router.patch(`/tickets/${ticket.id}`, data, { ...options, only });

    if (ticket.status === 'resolved') {
        return (
            <div className="flex items-center gap-2 border-b bg-card px-3 py-1.5 text-xs text-muted-foreground md:px-6">
                <TicketNumber ticket={ticket} />
                <span className="min-w-0 truncate">{ticket.subject}</span>
                <span className="hidden shrink-0 sm:inline">
                    {ticket.resolved_by
                        ? t('resolved by :name', { name: ticket.resolved_by })
                        : t('resolved')}{' '}
                    {ticket.resolved_at && listTime(ticket.resolved_at)}
                </span>
                <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-7 shrink-0 gap-1 text-xs"
                    onClick={() => patch({ status: 'open' })}
                >
                    <RotateCcw className="size-3.5" />
                    {t('Reopen ticket')}
                </Button>
            </div>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden border-b bg-card"
        >
            <div className="flex items-center gap-2 px-3 py-1.5 md:px-6">
                <TicketNumber ticket={ticket} className="text-xs" />
                <span
                    className="min-w-0 flex-1 truncate text-sm font-medium"
                    title={ticket.subject}
                >
                    {ticket.subject}
                </span>

                <PriorityMenu
                    value={ticket.priority}
                    onChange={(priority) => patch({ priority })}
                >
                    <button
                        type="button"
                        className="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        aria-label={t('Priority: :label', {
                            label: PRIORITY[ticket.priority].label,
                        })}
                    >
                        <PriorityBadge priority={ticket.priority} />
                    </button>
                </PriorityMenu>

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="hidden h-7 gap-1 px-2 text-xs text-muted-foreground sm:inline-flex"
                        >
                            {ticket.type ? types[ticket.type] : t('Set type')}
                            <ChevronDown className="size-3 opacity-60" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                            {t('Type')}
                        </DropdownMenuLabel>
                        <DropdownMenuRadioGroup
                            value={ticket.type ?? ''}
                            onValueChange={(v) => patch({ type: v || null })}
                        >
                            {Object.entries(types).map(([key, label]) => (
                                <DropdownMenuRadioItem key={key} value={key}>
                                    {label}
                                </DropdownMenuRadioItem>
                            ))}
                        </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                </DropdownMenu>

                <StatusMenu
                    value={ticket.status}
                    onChange={(status) => patch({ status })}
                >
                    <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1 px-2 text-xs"
                    >
                        {STATUS[ticket.status].label}
                        <ChevronDown className="size-3 opacity-60" />
                    </Button>
                </StatusMenu>
            </div>
        </motion.div>
    );
}

/** "Open ticket" in a chat's header, and the short form behind it. */
export function OpenTicket({
    conversationId,
    suggestion,
    types,
    only,
}: {
    conversationId: number;
    suggestion: string;
    types: TicketTypes;
    only: string[];
}) {
    const [open, setOpen] = useState(false);
    const form = useForm<{
        subject: string;
        priority: TicketPriority;
        type: string | null;
    }>({ subject: '', priority: 'normal', type: null });

    return (
        <>
            <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-muted-foreground"
                aria-label={t('Open ticket')}
                title={t('Open ticket')}
                onClick={() => {
                    form.setData('subject', suggestion.slice(0, 160));
                    form.clearErrors();
                    setOpen(true);
                }}
            >
                <TicketIcon />
                <span className="hidden 2xl:inline">{t('Open ticket')}</span>
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="lg:max-w-lg">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post(
                                `/conversations/${conversationId}/tickets`,
                                {
                                    ...options,
                                    only,
                                    onSuccess: () => {
                                        setOpen(false);
                                        form.reset();
                                    },
                                },
                            );
                        }}
                        className="grid gap-5"
                    >
                        <DialogHeader>
                            <DialogTitle>{t('Open a ticket')}</DialogTitle>
                            <DialogDescription>
                                {t(
                                    'Track this request until it is resolved. The customer is not told; nothing is sent to them.',
                                )}
                            </DialogDescription>
                        </DialogHeader>

                        <label className="grid gap-1.5">
                            <span className="text-sm font-medium">
                                {t('Subject')}
                            </span>
                            <Input
                                autoFocus
                                value={form.data.subject}
                                onChange={(e) =>
                                    form.setData('subject', e.target.value)
                                }
                                maxLength={160}
                                placeholder={t('Parcel has not arrived')}
                            />
                            <InputError message={form.errors.subject} />
                        </label>

                        <fieldset className="grid gap-1.5">
                            <legend className="mb-1.5 text-sm font-medium">
                                {t('Type')}
                            </legend>
                            <div className="flex flex-wrap gap-1.5">
                                {Object.entries(types).map(([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        aria-pressed={form.data.type === key}
                                        onClick={() =>
                                            form.setData(
                                                'type',
                                                form.data.type === key
                                                    ? null
                                                    : key,
                                            )
                                        }
                                        className={cn(
                                            'rounded-full border px-3 py-1 text-sm transition-colors hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                            form.data.type === key &&
                                                'border-foreground bg-foreground text-background hover:bg-foreground/90',
                                        )}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </fieldset>

                        <fieldset className="grid gap-1.5">
                            <legend className="mb-1.5 text-sm font-medium">
                                {t('Priority')}
                            </legend>
                            <div
                                role="radiogroup"
                                className="grid grid-cols-4 gap-1 rounded-xl bg-foreground/[0.05] p-1"
                            >
                                {PRIORITIES.map((p) => (
                                    <button
                                        key={p}
                                        type="button"
                                        role="radio"
                                        aria-checked={form.data.priority === p}
                                        onClick={() =>
                                            form.setData('priority', p)
                                        }
                                        className={cn(
                                            'rounded-lg py-1.5 text-sm text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                            form.data.priority === p &&
                                                'bg-card font-medium text-foreground shadow-sm',
                                        )}
                                    >
                                        {PRIORITY[p].label}
                                    </button>
                                ))}
                            </div>
                        </fieldset>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setOpen(false)}
                            >
                                {t('Cancel')}
                            </Button>
                            <Button
                                type="submit"
                                disabled={
                                    form.processing || !form.data.subject.trim()
                                }
                            >
                                {t('Open ticket')}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
