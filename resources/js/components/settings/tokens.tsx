import { router, useForm } from '@inertiajs/react';
import { KeyRound, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import ApiController from '@/actions/App/Http/Controllers/Settings/ApiController';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { listTime } from '@/lib/chat';
import { t } from '@/lib/i18n';

export type Token = {
    id: number;
    name: string;
    last_used_at: string | null;
    created_at: string;
};

const keep = { preserveScroll: true } as const;

export function Tokens({
    tokens,
    rate_limit,
}: {
    tokens: Token[];
    rate_limit: number;
}) {
    return (
        <>
            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('Personal API tokens')}
                    description={t(
                        'For other systems, such as n8n, that act as you. Replies sent with these tokens show your name.',
                    )}
                />
                <TokenForm />
                <TokenList tokens={tokens} />
                <div className="rounded-xl border bg-foreground/[0.03] px-4 py-3.5 text-xs leading-relaxed text-muted-foreground">
                    {t(
                        'Send the token in this header, to addresses under /api/mcp/v1:',
                    )}{' '}
                    <code className="rounded bg-muted px-1 py-0.5 text-foreground">
                        {'Authorization: Bearer <token>'}
                    </code>
                    .{' '}
                    {t(
                        'Every address is listed at /api/mcp/v1/catalog. Limit of :count requests a minute per token.',
                        { count: rate_limit },
                    )}
                </div>
            </div>
        </>
    );
}

function TokenForm() {
    const form = useForm({ name: '' });

    return (
        <form
            className="flex items-start gap-2"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(ApiController.createToken.url(), {
                    ...keep,
                    onSuccess: () => form.reset(),
                });
            }}
        >
            <div className="flex-1">
                <Label htmlFor="token-name" className="sr-only">
                    {t('Token name')}
                </Label>
                <Input
                    id="token-name"
                    placeholder={t('For example: n8n, report script')}
                    value={form.data.name}
                    onChange={(e) => form.setData('name', e.target.value)}
                    maxLength={60}
                />
                <InputError className="mt-2" message={form.errors.name} />
            </div>
            <Button type="submit" disabled={form.processing || !form.data.name}>
                {t('Create token')}
            </Button>
        </form>
    );
}

function TokenList({ tokens }: { tokens: Token[] }) {
    if (tokens.length === 0) {
        return (
            <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                {t(
                    'No tokens yet. Name each one after the system that will use it.',
                )}
            </p>
        );
    }

    return (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            <AnimatePresence initial={false}>
                {tokens.map((token) => (
                    <motion.li
                        key={token.id}
                        layout
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        className="flex items-center gap-3 px-4 py-3"
                    >
                        <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                                {token.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {t('Created :time', {
                                    time: listTime(token.created_at),
                                })}
                                {', '}
                                {token.last_used_at
                                    ? t('last used :time', {
                                          time: listTime(token.last_used_at),
                                      })
                                    : t('never used')}
                            </p>
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={t('Revoke token :name', {
                                name: token.name,
                            })}
                            onClick={() =>
                                router.delete(
                                    ApiController.revokeToken.url(token.id),
                                    keep,
                                )
                            }
                        >
                            <Trash2 className="size-4" />
                        </Button>
                    </motion.li>
                ))}
            </AnimatePresence>
        </ul>
    );
}
