import { useForm, usePage } from '@inertiajs/react';
import { Ban, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { api, formatPhone } from '@/lib/chat';
import { t, tn } from '@/lib/i18n';

/** What deleting a ticket can take along: asked for when the dialog opens. */
type Removal = { sender: string; blocked: boolean; siblings: number };

/** The menu rows that lead to the dialog. Blocking changes things for everyone: owners and admins. */
export function DeleteTicketItems({
    onPick,
}: {
    onPick: (block: boolean) => void;
}) {
    const { manager } = usePage().props.auth;

    return (
        <>
            <DropdownMenuItem onSelect={() => onPick(false)}>
                <Trash2 />
                {t('Delete ticket')}
            </DropdownMenuItem>
            {manager && (
                <DropdownMenuItem onSelect={() => onPick(true)}>
                    <Ban />
                    {t('Delete and block sender')}
                </DropdownMenuItem>
            )}
        </>
    );
}

/** Delete a ticket opened by mistake, and stop its sender from opening more. */
export function DeleteTicket({
    ticketId,
    block,
    only,
    onClose,
}: {
    ticketId: number;
    /** Start with the sender blocked and their other tickets picked. */
    block: boolean;
    only: string[];
    onClose: () => void;
}) {
    const { manager } = usePage().props.auth;
    const [info, setInfo] = useState<Removal | null>(null);
    const form = useForm({ block, siblings: block });

    useEffect(() => {
        let here = true;

        if (manager) {
            api<Removal>(`/tickets/${ticketId}/removal`)
                .then((r) => here && setInfo(r))
                .catch(() => {});
        }

        return () => {
            here = false;
        };
    }, [manager, ticketId]);

    const siblings = info?.siblings ?? 0;
    const total = form.data.siblings ? siblings + 1 : 1;
    const sender =
        info && /^\d+$/.test(info.sender)
            ? formatPhone(info.sender)
            : info?.sender;

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="lg:max-w-md">
                <form
                    className="grid gap-5"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.delete(`/tickets/${ticketId}`, {
                            preserveScroll: true,
                            preserveState: true,
                            only,
                            onSuccess: onClose,
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {t('Delete ticket #:id?', { id: ticketId })}
                        </DialogTitle>
                        <DialogDescription>
                            {t(
                                "The chat and its messages stay in the Inbox. This can't be undone.",
                            )}
                        </DialogDescription>
                    </DialogHeader>

                    {info && (!info.blocked || siblings > 0) && (
                        <div className="grid gap-3">
                            {!info.blocked && (
                                <Choice
                                    checked={form.data.block}
                                    onChange={(v) => form.setData('block', v)}
                                    label={t('Block :sender', { sender })}
                                    hint={t(
                                        'Their messages still come in, but never open a ticket by themselves, on any line. Unblock in Settings, under Auto-tickets.',
                                    )}
                                />
                            )}
                            {siblings > 0 && (
                                <Choice
                                    checked={form.data.siblings}
                                    onChange={(v) =>
                                        form.setData('siblings', v)
                                    }
                                    label={tn(
                                        siblings,
                                        'Also delete their :count other automatic ticket',
                                        'Also delete their :count other automatic tickets',
                                    )}
                                    hint={t(
                                        'Only those not resolved that nobody has replied to.',
                                    )}
                                />
                            )}
                        </div>
                    )}

                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={onClose}>
                            {t('Cancel')}
                        </Button>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={form.processing || (block && !info)}
                        >
                            {total === 1
                                ? t('Delete ticket')
                                : t('Delete :count tickets', { count: total })}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function Choice({
    checked,
    onChange,
    label,
    hint,
}: {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    hint: string;
}) {
    return (
        <label className="flex items-start gap-3">
            <Checkbox
                className="mt-0.5"
                checked={checked}
                onCheckedChange={(v) => onChange(v === true)}
            />
            <span className="min-w-0">
                <span className="block text-[0.9375rem] font-medium break-words">
                    {label}
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground">
                    {hint}
                </span>
            </span>
        </label>
    );
}
