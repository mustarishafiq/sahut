import { Head, router, useForm } from '@inertiajs/react';
import { KeyRound, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import ApiController from '@/actions/App/Http/Controllers/Settings/ApiController';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { SecretDialog, useFlashSecret } from '@/components/secret';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { listTime } from '@/lib/chat';
import { tokens as tokensPage } from '@/routes/api-settings';

type Token = {
    id: number;
    name: string;
    last_used_at: string | null;
    created_at: string;
};

const keep = { preserveScroll: true } as const;

export default function Tokens({
    tokens,
    rate_limit,
}: {
    tokens: Token[];
    rate_limit: number;
}) {
    const [secret, clearSecret] = useFlashSecret();

    return (
        <>
            <Head title="API tokens" />
            <h1 className="sr-only">API tokens</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Personal API tokens"
                    description="For other systems, such as n8n, that act as you. Replies sent with these tokens show your name."
                />
                <TokenForm />
                <TokenList tokens={tokens} />
                <div className="rounded-xl border bg-foreground/[0.03] px-4 py-3.5 text-xs leading-relaxed text-muted-foreground">
                    Send the token in the{' '}
                    <code className="rounded bg-muted px-1 py-0.5 text-foreground">
                        Authorization: Bearer &lt;token&gt;
                    </code>{' '}
                    header to{' '}
                    <code className="rounded bg-muted px-1 py-0.5 text-foreground">
                        /api/mcp/v1
                    </code>
                    . The list of endpoints is at{' '}
                    <code className="rounded bg-muted px-1 py-0.5 text-foreground">
                        /api/mcp/v1/catalog
                    </code>
                    . Limit of {rate_limit} requests a minute per token.
                </div>
            </div>

            <SecretDialog secret={secret} onClose={clearSecret} />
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
                    Token name
                </Label>
                <Input
                    id="token-name"
                    placeholder="For example: n8n, report script"
                    value={form.data.name}
                    onChange={(e) => form.setData('name', e.target.value)}
                    maxLength={60}
                />
                <InputError className="mt-2" message={form.errors.name} />
            </div>
            <Button type="submit" disabled={form.processing || !form.data.name}>
                Create token
            </Button>
        </form>
    );
}

function TokenList({ tokens }: { tokens: Token[] }) {
    if (tokens.length === 0) {
        return (
            <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No tokens yet. Name each one after the system that will use it.
            </p>
        );
    }

    return (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            <AnimatePresence initial={false}>
                {tokens.map((t) => (
                    <motion.li
                        key={t.id}
                        layout
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        className="flex items-center gap-3 px-4 py-3"
                    >
                        <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                                {t.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Created {listTime(t.created_at)} ·{' '}
                                {t.last_used_at
                                    ? `last used ${listTime(t.last_used_at)}`
                                    : 'never used'}
                            </p>
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={`Revoke token ${t.name}`}
                            onClick={() =>
                                router.delete(
                                    ApiController.revokeToken.url(t.id),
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

Tokens.layout = {
    breadcrumbs: [{ title: 'API tokens', href: tokensPage() }],
};
