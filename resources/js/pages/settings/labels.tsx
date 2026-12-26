import { Head, Link, router, useForm } from '@inertiajs/react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { LabelChip } from '@/components/chat/labels';
import Heading from '@/components/heading';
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
import { Input } from '@/components/ui/input';
import type { Label } from '@/types/chat';

type Row = Label & { chats: number };

/** The labels staff put on chats: add, rename, remove. Putting them on chats happens in the Inbox. */
export default function Labels({ labels }: { labels: Row[] }) {
    const add = useForm({ name: '' });
    const [removing, setRemoving] = useState<Row | null>(null);

    return (
        <>
            <Head title="Labels" />
            <h1 className="sr-only">Labels</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Labels"
                    description="Labels sort chats by what they are about, such as Order, Complaint or Wholesale. Put them on a chat from its header in the Inbox, and filter the Inbox by them. Everyone shares the same labels."
                />

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        add.post('/labels', {
                            preserveScroll: true,
                            onSuccess: () => add.reset(),
                        });
                    }}
                    className="flex items-start gap-2"
                >
                    <div className="flex-1">
                        <Input
                            value={add.data.name}
                            onChange={(e) =>
                                add.setData('name', e.target.value)
                            }
                            placeholder="New label, such as Wholesale"
                            aria-label="New label"
                            maxLength={40}
                        />
                        <InputError message={add.errors.name} />
                    </div>
                    <Button
                        type="submit"
                        disabled={add.processing || !add.data.name.trim()}
                    >
                        <Plus /> Add label
                    </Button>
                </form>

                {labels.length === 0 ? (
                    <p className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
                        No labels yet. Add one above, or type a name in a chat's
                        label menu in the Inbox.
                    </p>
                ) : (
                    <ul className="divide-y rounded-2xl border bg-card">
                        <AnimatePresence initial={false}>
                            {labels.map((label) => (
                                <LabelRow
                                    key={label.id}
                                    label={label}
                                    onRemove={() => setRemoving(label)}
                                />
                            ))}
                        </AnimatePresence>
                    </ul>
                )}
            </div>

            <Dialog
                open={removing !== null}
                onOpenChange={(o) => !o && setRemoving(null)}
            >
                <DialogContent className="lg:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Remove {removing?.name}?</DialogTitle>
                        <DialogDescription>
                            {removing?.chats
                                ? `It comes off the ${removing.chats} ${removing.chats === 1 ? 'chat' : 'chats'} it is on. The chats themselves stay.`
                                : 'No chat has this label.'}{' '}
                            This can't be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setRemoving(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() =>
                                removing &&
                                router.delete(`/labels/${removing.id}`, {
                                    preserveScroll: true,
                                    onFinish: () => setRemoving(null),
                                })
                            }
                        >
                            Remove label
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function LabelRow({ label, onRemove }: { label: Row; onRemove: () => void }) {
    const [editing, setEditing] = useState(false);
    const form = useForm({ name: label.name });

    const save = () =>
        form.patch(`/labels/${label.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditing(false),
        });

    return (
        <motion.li
            layout
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
        >
            <div className="flex items-center gap-3 px-4 py-3">
                {editing ? (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            save();
                        }}
                        className="flex flex-1 items-start gap-2"
                    >
                        <div className="flex-1">
                            <Input
                                autoFocus
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData('name', e.target.value)
                                }
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        form.reset();
                                        setEditing(false);
                                    }
                                }}
                                aria-label={`New name for ${label.name}`}
                                maxLength={40}
                                className="h-8"
                            />
                            <InputError message={form.errors.name} />
                        </div>
                        <Button
                            type="submit"
                            size="icon"
                            className="size-8"
                            disabled={form.processing}
                            aria-label="Save name"
                        >
                            <Check />
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => {
                                form.reset();
                                setEditing(false);
                            }}
                            aria-label="Cancel"
                        >
                            <X />
                        </Button>
                    </form>
                ) : (
                    <>
                        <LabelChip label={label} className="text-xs" />
                        {label.chats > 0 ? (
                            <Link
                                href={`/inbox?view=all&label=${label.id}`}
                                className="text-xs text-muted-foreground tabular-nums hover:text-foreground hover:underline"
                            >
                                {label.chats}{' '}
                                {label.chats === 1 ? 'chat' : 'chats'}
                            </Link>
                        ) : (
                            <span className="text-xs text-muted-foreground">
                                Not on any chat
                            </span>
                        )}
                        <div className="ml-auto flex items-center gap-1">
                            <Button
                                variant="ghost"
                                size="icon"
                                className="size-8 text-muted-foreground"
                                onClick={() => setEditing(true)}
                                aria-label={`Rename ${label.name}`}
                            >
                                <Pencil />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="size-8 text-muted-foreground hover:text-destructive"
                                onClick={onRemove}
                                aria-label={`Remove ${label.name}`}
                            >
                                <Trash2 />
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </motion.li>
    );
}

Labels.layout = {
    breadcrumbs: [{ title: 'Labels', href: '/settings/labels' }],
};
