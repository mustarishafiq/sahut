import { Head, Link, router, useForm } from '@inertiajs/react';
import { ChevronRight, MessageCircle, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { LabelChip } from '@/components/chat/labels';
import InputError from '@/components/input-error';
import { panelAction, panelDanger } from '@/components/panel';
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
import { t, tn } from '@/lib/i18n';

type Row = Label & { chats: number };

/** The labels staff put on chats: add, rename, remove. Putting them on chats happens in the Inbox. */
export default function Labels({ labels }: { labels: Row[] }) {
    const add = useForm({ name: '' });
    const [openId, setOpenId] = useState<number | null>(null);
    const [removing, setRemoving] = useState<Row | null>(null);
    const opened = labels.find((l) => l.id === openId) ?? null;

    return (
        <>
            <Head title={t('Labels')} />

            <p className="max-w-prose text-[0.9375rem] text-muted-foreground">
                {t(
                    'Labels say what a chat is about. Put them on in the Inbox; the whole team shares them.',
                )}
            </p>

            <section className="overflow-hidden rounded-2xl border bg-card">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        add.post('/labels', {
                            preserveScroll: true,
                            onSuccess: () => add.reset(),
                        });
                    }}
                    className="flex items-start gap-2 p-4 sm:px-5"
                >
                    <div className="min-w-0 flex-1">
                        <Input
                            value={add.data.name}
                            onChange={(e) =>
                                add.setData('name', e.target.value)
                            }
                            placeholder={t('New label')}
                            aria-label={t('New label')}
                            maxLength={40}
                            className="h-11 lg:h-10"
                        />
                        <InputError message={add.errors.name} />
                    </div>
                    <Button
                        type="submit"
                        className="h-11 lg:h-10"
                        disabled={add.processing || !add.data.name.trim()}
                    >
                        {t('Add')}
                    </Button>
                </form>

                {labels.length === 0 ? (
                    <p className="border-t px-6 py-10 text-center text-[0.9375rem] text-muted-foreground">
                        {t('No labels yet. Try Order, Complaint or Wholesale.')}
                    </p>
                ) : (
                    <ul className="divide-y border-t">
                        <AnimatePresence initial={false}>
                            {labels.map((label) => (
                                <motion.li
                                    key={label.id}
                                    layout
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.18 }}
                                    className="overflow-hidden"
                                >
                                    <button
                                        type="button"
                                        onClick={() => setOpenId(label.id)}
                                        className="flex min-h-15 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5"
                                    >
                                        <span className="flex min-w-0 flex-1">
                                            <LabelChip
                                                label={label}
                                                className="max-w-full rounded-lg px-3 py-1 text-[0.9375rem]"
                                            />
                                        </span>
                                        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                                            {label.chats > 0
                                                ? tn(
                                                      label.chats,
                                                      ':count chat',
                                                      ':count chats',
                                                  )
                                                : t('Not used')}
                                        </span>
                                        <ChevronRight
                                            aria-hidden
                                            className="size-4 shrink-0 text-muted-foreground"
                                        />
                                    </button>
                                </motion.li>
                            ))}
                        </AnimatePresence>
                    </ul>
                )}
            </section>

            <Dialog
                open={opened !== null}
                onOpenChange={(o) => !o && setOpenId(null)}
            >
                <DialogContent
                    className="lg:max-w-md"
                    // No keyboard over the panel before the name is tapped.
                    onOpenAutoFocus={(e) => e.preventDefault()}
                >
                    {opened && (
                        <LabelDetails
                            key={opened.id}
                            label={opened}
                            onDone={() => setOpenId(null)}
                            onRemove={() => {
                                setOpenId(null);
                                setRemoving(opened);
                            }}
                        />
                    )}
                </DialogContent>
            </Dialog>

            <Dialog
                open={removing !== null}
                onOpenChange={(o) => !o && setRemoving(null)}
            >
                <DialogContent className="lg:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {t('Remove :name?', { name: removing?.name })}
                        </DialogTitle>
                        <DialogDescription>
                            {removing?.chats
                                ? tn(
                                      removing.chats,
                                      'It comes off the :count chat it is on. The chat itself stays.',
                                      'It comes off the :count chats it is on. The chats themselves stay.',
                                  )
                                : t('No chat has this label.')}{' '}
                            {t("This can't be undone.")}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setRemoving(null)}
                        >
                            {t('Cancel')}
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
                            {t('Remove label')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function LabelDetails({
    label,
    onDone,
    onRemove,
}: {
    label: Row;
    onDone: () => void;
    onRemove: () => void;
}) {
    const form = useForm({ name: label.name });

    return (
        <>
            <div className="flex min-w-0 flex-col items-start gap-2 pr-8">
                <DialogTitle>{t('Label')}</DialogTitle>
                <DialogDescription className="sr-only">
                    {t('Rename or remove this label')}
                </DialogDescription>
                <LabelChip
                    label={{ name: form.data.name || label.name }}
                    className="max-w-full rounded-lg px-3 py-1 text-base"
                />
            </div>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/labels/${label.id}`, {
                        preserveScroll: true,
                        onSuccess: onDone,
                    });
                }}
                className="flex items-start gap-2"
            >
                <div className="min-w-0 flex-1">
                    <Input
                        value={form.data.name}
                        onChange={(e) => form.setData('name', e.target.value)}
                        aria-label={t('New name for :name', {
                            name: label.name,
                        })}
                        maxLength={40}
                        className="h-11 lg:h-10"
                    />
                    <InputError message={form.errors.name} />
                </div>
                <Button
                    type="submit"
                    className="h-11 lg:h-10"
                    disabled={
                        form.processing ||
                        !form.isDirty ||
                        !form.data.name.trim()
                    }
                >
                    {t('Save')}
                </Button>
            </form>
            <div className="-mx-3 grid">
                {label.chats > 0 && (
                    <Link
                        href={`/inbox?view=all&label=${label.id}`}
                        className={panelAction}
                    >
                        <MessageCircle />
                        {t('See its chats')}
                    </Link>
                )}
                <button
                    type="button"
                    className={panelDanger}
                    onClick={onRemove}
                >
                    <Trash2 />
                    {t('Remove label')}
                </button>
            </div>
        </>
    );
}
