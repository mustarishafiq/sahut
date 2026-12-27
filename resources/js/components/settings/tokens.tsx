import { router, useForm } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import ApiController from '@/actions/App/Http/Controllers/Settings/ApiController';
import InputError from '@/components/input-error';
import { Fold } from '@/components/panel';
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
import { listTime } from '@/lib/chat';
import { t } from '@/lib/i18n';

export type Token = {
    id: number;
    name: string;
    last_used_at: string | null;
    created_at: string;
};

const keep = { preserveScroll: true, preserveState: true } as const;

/** Keys for other systems that act as this person: a row each, and a panel to make one. */
export function Tokens({
    tokens,
    rate_limit,
}: {
    tokens: Token[];
    rate_limit: number;
}) {
    const [adding, setAdding] = useState(false);
    const [revoking, setRevoking] = useState<Token | null>(null);

    return (
        <section className="overflow-hidden rounded-2xl border bg-card">
            <div className="px-4 pt-5 pb-4 sm:px-5">
                <h2 className="text-lg leading-snug font-semibold tracking-tight">
                    {t('Your API tokens')}
                </h2>
                <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
                    {t(
                        'For other systems, such as n8n. What they send carries your name.',
                    )}
                </p>
            </div>

            <ul className="divide-y border-t">
                <AnimatePresence initial={false}>
                    {tokens.map((token) => (
                        <motion.li
                            key={token.id}
                            layout
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="flex items-center gap-3 overflow-hidden px-4 sm:px-5"
                        >
                            <div className="min-w-0 flex-1 py-3.5">
                                <p className="truncate text-base leading-snug font-medium">
                                    {token.name}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                    {token.last_used_at
                                        ? t('Last used :time', {
                                              time: listTime(
                                                  token.last_used_at,
                                              ),
                                          })
                                        : t('Not used yet')}
                                </p>
                            </div>
                            <Button
                                variant="ghost"
                                className="h-10 px-2.5 text-muted-foreground hover:text-destructive"
                                aria-label={t('Revoke token :name', {
                                    name: token.name,
                                })}
                                onClick={() => setRevoking(token)}
                            >
                                {t('Revoke')}
                            </Button>
                        </motion.li>
                    ))}
                </AnimatePresence>
                <li>
                    <button
                        type="button"
                        onClick={() => setAdding(true)}
                        className="flex h-14 w-full items-center gap-2.5 px-4 text-base font-medium transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5"
                    >
                        <Plus className="size-5 text-muted-foreground" />
                        {t('New token')}
                    </button>
                </li>
            </ul>

            <Fold title={t('How to use a token')}>
                <div className="grid gap-3 text-muted-foreground">
                    <p>
                        {t(
                            'Send it in this header, to addresses under /api/mcp/v1:',
                        )}
                    </p>
                    <code className="rounded-lg bg-foreground/[0.05] px-3 py-2 text-sm break-all text-foreground">
                        {'Authorization: Bearer <token>'}
                    </code>
                    <p>
                        {t(
                            'Every address is listed at /api/mcp/v1/catalog. Limit of :count requests a minute per token.',
                            { count: rate_limit },
                        )}
                    </p>
                </div>
            </Fold>

            <Dialog open={adding} onOpenChange={setAdding}>
                <DialogContent className="lg:max-w-md">
                    <TokenForm onDone={() => setAdding(false)} />
                </DialogContent>
            </Dialog>

            <Dialog
                open={revoking !== null}
                onOpenChange={(o) => !o && setRevoking(null)}
            >
                <DialogContent className="lg:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {t('Revoke :name?', { name: revoking?.name })}
                        </DialogTitle>
                        <DialogDescription>
                            {t(
                                'The system that uses this token stops working with Sahut right away.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setRevoking(null)}
                        >
                            {t('Cancel')}
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() =>
                                revoking &&
                                router.delete(
                                    ApiController.revokeToken.url(revoking.id),
                                    {
                                        ...keep,
                                        onFinish: () => setRevoking(null),
                                    },
                                )
                            }
                        >
                            {t('Revoke')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    );
}

function TokenForm({ onDone }: { onDone: () => void }) {
    const form = useForm({ name: '' });

    return (
        <form
            className="grid gap-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(ApiController.createToken.url(), {
                    ...keep,
                    onSuccess: onDone,
                });
            }}
        >
            <div className="pr-8">
                <DialogTitle>{t('New token')}</DialogTitle>
                <DialogDescription className="mt-1.5 text-[0.9375rem]">
                    {t('Name it after the system that will use it.')}
                </DialogDescription>
            </div>
            <div>
                <Input
                    aria-label={t('Token name')}
                    placeholder={t('For example: n8n')}
                    value={form.data.name}
                    onChange={(e) => form.setData('name', e.target.value)}
                    maxLength={60}
                    className="h-12 lg:h-10"
                />
                <InputError className="mt-2" message={form.errors.name} />
            </div>
            <Button
                type="submit"
                className="h-12 lg:h-10"
                disabled={form.processing || !form.data.name.trim()}
            >
                {t('Create token')}
            </Button>
        </form>
    );
}
