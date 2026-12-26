import { Check, ChevronDown, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { hue, initials } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Person } from '@/types/chat';
import { t } from '@/lib/i18n';

/** Who is handling a chat, and handing it to someone else: a panel on phones and tablets, a dialog on computers. */
export function AssignButton({
    assignee,
    users,
    meId,
    onAssign,
}: {
    assignee: Person | null;
    users: Person[];
    meId: number;
    onAssign: (id: number | null) => void;
}) {
    const [open, setOpen] = useState(false);
    const pick = (id: number | null) => {
        setOpen(false);

        if (id !== (assignee?.id ?? null)) {
            onAssign(id);
        }
    };
    // You first: taking a chat yourself is the most common choice.
    const people = [...users].sort(
        (a, b) => Number(b.id === meId) - Number(a.id === meId),
    );

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 px-2.5 max-lg:h-10"
                    aria-label={
                        assignee
                            ? t('Handled by :name. Hand over', {
                                  name: assignee.name,
                              })
                            : t('Assign this chat')
                    }
                >
                    {assignee ? (
                        <span className="grid size-5 place-items-center rounded-full bg-foreground/[0.08] text-[0.5625rem] font-semibold">
                            {initials(assignee.name)}
                        </span>
                    ) : (
                        <UserRound className="text-muted-foreground" />
                    )}
                    <span className="hidden max-w-24 truncate @lg:inline">
                        {assignee
                            ? assignee.id === meId
                                ? t('You')
                                : assignee.name
                            : t('Assign')}
                    </span>
                    <ChevronDown className="hidden opacity-60 @lg:block" />
                </Button>
            </DialogTrigger>
            <DialogContent className="gap-3 p-4 lg:max-w-sm">
                <div className="px-2 pt-1 pr-8">
                    <DialogTitle>{t('Hand this chat to')}</DialogTitle>
                    <DialogDescription className="mt-1.5">
                        {t('They see it under Mine.')}
                    </DialogDescription>
                </div>
                <ul>
                    {people.map((u) => (
                        <li key={u.id}>
                            <Row
                                on={u.id === assignee?.id}
                                onClick={() => pick(u.id)}
                            >
                                <span
                                    aria-hidden
                                    data-who
                                    style={
                                        {
                                            '--who': hue(u.name),
                                        } as React.CSSProperties
                                    }
                                    className="grid size-9 shrink-0 place-items-center rounded-full bg-(--who-soft) text-xs font-semibold text-(--who-ink)"
                                >
                                    {initials(u.name)}
                                </span>
                                <span className="truncate font-medium">
                                    {u.name}
                                    {u.id === meId && (
                                        <span className="font-normal text-muted-foreground">
                                            {' '}
                                            {t('(you)')}
                                        </span>
                                    )}
                                </span>
                            </Row>
                        </li>
                    ))}
                    <li>
                        <Row on={!assignee} onClick={() => pick(null)}>
                            <span
                                aria-hidden
                                className="grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-input text-muted-foreground"
                            >
                                <UserRound className="size-4" />
                            </span>
                            {t('No one')}
                        </Row>
                    </li>
                </ul>
            </DialogContent>
        </Dialog>
    );
}

function Row({
    on,
    onClick,
    children,
}: {
    on: boolean;
    onClick: () => void;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            aria-pressed={on}
            onClick={onClick}
            className={cn(
                'flex min-h-13 w-full items-center gap-3 rounded-xl px-2.5 text-left text-[0.9375rem] transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                on && 'bg-muted',
            )}
        >
            {children}
            {on && <Check className="ml-auto size-4 shrink-0 text-primary" />}
        </button>
    );
}
