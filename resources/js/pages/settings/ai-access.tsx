import { Head, router } from '@inertiajs/react';
import { Bot, KeyRound } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import ApiController from '@/actions/App/Http/Controllers/Settings/ApiController';
import Heading from '@/components/heading';
import { CopyButton, SecretDialog, useFlashSecret } from '@/components/secret';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { listTime } from '@/lib/chat';
import { cn } from '@/lib/utils';
import { mcp as mcpPage } from '@/routes/api-settings';

type McpSettings = {
    base_url: string;
    catalog_url: string;
    has_key: boolean;
    env_keys: number;
    key_last_used_at: string | null;
    allow_send: boolean;
    rate_limit: number;
};

const keep = { preserveScroll: true } as const;

export default function AiAccess({ mcp }: { mcp: McpSettings }) {
    const [secret, clearSecret] = useFlashSecret();
    const [confirmRevoke, setConfirmRevoke] = useState(false);

    const keyReady = mcp.has_key || mcp.env_keys > 0;

    return (
        <>
            <Head title="AI access" />
            <h1 className="sr-only">AI access</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="AI access (MCP)"
                    description="Let an AI gateway or MCP client read the inbox, summaries and line status through the API at /api/mcp/v1."
                />

                <dl className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
                    <Row label="Base URL" value={mcp.base_url} />
                    <Row label="Catalog URL" value={mcp.catalog_url} />
                    <div className="flex items-center gap-3 px-4 py-3">
                        <dt className="w-28 shrink-0 text-muted-foreground">
                            API Key
                        </dt>
                        <dd className="flex min-w-0 flex-1 items-center gap-2">
                            <span
                                className={cn(
                                    'size-2 rounded-full',
                                    keyReady
                                        ? 'bg-(--line-moss)'
                                        : 'bg-muted-foreground/40',
                                )}
                                aria-hidden
                            />
                            <span className="truncate">
                                {mcp.has_key
                                    ? mcp.key_last_used_at
                                        ? `Active · last used ${listTime(mcp.key_last_used_at)}`
                                        : 'Active · never used'
                                    : mcp.env_keys > 0
                                      ? 'Set in .env (MCP_API_KEY)'
                                      : 'No key yet'}
                            </span>
                        </dd>
                    </div>
                </dl>

                <div className="flex flex-wrap gap-2">
                    <Button
                        onClick={() =>
                            router.post(
                                ApiController.generateKey.url(),
                                {},
                                keep,
                            )
                        }
                    >
                        <KeyRound />
                        {mcp.has_key ? 'Generate new key' : 'Generate MCP key'}
                    </Button>
                    {mcp.has_key && (
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmRevoke(true)}
                        >
                            Revoke key
                        </Button>
                    )}
                </div>
                {mcp.has_key && (
                    <p className="-mt-3 text-xs text-muted-foreground">
                        A new key replaces the old one right away: update your
                        AI gateway after you generate it.
                    </p>
                )}

                <SendSwitch allowed={mcp.allow_send} />

                <p className="text-xs text-muted-foreground">
                    Limit of {mcp.rate_limit} requests a minute per key or
                    token. Every call is logged in storage/logs/api.
                </p>
            </div>

            <SecretDialog secret={secret} onClose={clearSecret} />

            <Dialog open={confirmRevoke} onOpenChange={setConfirmRevoke}>
                <DialogContent className="lg:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Revoke the MCP key?</DialogTitle>
                        <DialogDescription>
                            Your AI gateway can no longer read Sahut until you
                            generate a new key and enter it there.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmRevoke(false)}
                        >
                            Keep key
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() =>
                                router.delete(ApiController.revokeKey.url(), {
                                    ...keep,
                                    onFinish: () => setConfirmRevoke(false),
                                })
                            }
                        >
                            Revoke key
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center gap-3 px-4 py-3">
            <dt className="w-28 shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 flex-1 truncate font-medium">{value}</dd>
            <CopyButton value={value} label={`Copy ${label}`} />
        </div>
    );
}

function SendSwitch({ allowed }: { allowed: boolean }) {
    const [busy, setBusy] = useState(false);

    return (
        <div className="flex items-start gap-4 rounded-xl border bg-card px-4 py-3.5">
            <Bot className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
                <p id="ai-send-label" className="text-sm font-medium">
                    AI can reply
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                    When on, your AI gateway can send text replies through the
                    MCP key, labelled &ldquo;AI assistant&rdquo;. When off, it
                    can only read.
                </p>
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={allowed}
                aria-labelledby="ai-send-label"
                disabled={busy}
                onClick={() =>
                    router.put(
                        ApiController.updateSend.url(),
                        { allow_send: !allowed },
                        {
                            ...keep,
                            onStart: () => setBusy(true),
                            onFinish: () => setBusy(false),
                        },
                    )
                }
                className={cn(
                    'relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60',
                    allowed ? 'bg-primary' : 'bg-foreground/15',
                )}
            >
                <motion.span
                    layout
                    transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                    className={cn(
                        'size-5 rounded-full bg-white shadow-sm',
                        allowed ? 'ml-[18px]' : 'ml-0.5',
                    )}
                />
            </button>
        </div>
    );
}

AiAccess.layout = {
    breadcrumbs: [{ title: 'AI access', href: mcpPage() }],
};
