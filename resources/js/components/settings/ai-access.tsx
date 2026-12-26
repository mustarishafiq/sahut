import { router } from '@inertiajs/react';
import { Bot, KeyRound } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import ApiController from '@/actions/App/Http/Controllers/Settings/ApiController';
import Heading from '@/components/heading';
import { CopyButton } from '@/components/secret';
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
import { t } from '@/lib/i18n';

export type McpSettings = {
    base_url: string;
    catalog_url: string;
    has_key: boolean;
    env_keys: number;
    key_last_used_at: string | null;
    allow_send: boolean;
    rate_limit: number;
};

const keep = { preserveScroll: true } as const;

export function AiAccess({ mcp }: { mcp: McpSettings }) {
    const [confirmRevoke, setConfirmRevoke] = useState(false);

    const keyReady = mcp.has_key || mcp.env_keys > 0;

    return (
        <>
            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('AI access (MCP)')}
                    description={t(
                        'Let an AI gateway or MCP client read the inbox, summaries and line status through the API at /api/mcp/v1.',
                    )}
                />

                <dl className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
                    <Row label={t('Base URL')} value={mcp.base_url} />
                    <Row label={t('Catalog URL')} value={mcp.catalog_url} />
                    <div className="flex items-center gap-3 px-4 py-3">
                        <dt className="w-28 shrink-0 text-muted-foreground">
                            {t('API Key')}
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
                                        ? t('Active · last used :time', {
                                              time: listTime(
                                                  mcp.key_last_used_at,
                                              ),
                                          })
                                        : t('Active · never used')
                                    : mcp.env_keys > 0
                                      ? t('Set in .env (MCP_API_KEY)')
                                      : t('No key yet')}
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
                        {mcp.has_key
                            ? t('Generate new key')
                            : t('Generate MCP key')}
                    </Button>
                    {mcp.has_key && (
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmRevoke(true)}
                        >
                            {t('Revoke key')}
                        </Button>
                    )}
                </div>
                {mcp.has_key && (
                    <p className="-mt-3 text-xs text-muted-foreground">
                        {t(
                            'A new key replaces the old one right away: update your AI gateway after you generate it.',
                        )}
                    </p>
                )}

                <SendSwitch allowed={mcp.allow_send} />

                <p className="text-xs text-muted-foreground">
                    {t(
                        'Limit of :ratelimit requests a minute per key or token. Every call is logged in storage/logs/api.',
                        { ratelimit: mcp.rate_limit },
                    )}
                </p>
            </div>

            <Dialog open={confirmRevoke} onOpenChange={setConfirmRevoke}>
                <DialogContent className="lg:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{t('Revoke the MCP key?')}</DialogTitle>
                        <DialogDescription>
                            {t(
                                'Your AI gateway can no longer read Sahut until you generate a new key and enter it there.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmRevoke(false)}
                        >
                            {t('Keep key')}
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
                            {t('Revoke key')}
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
            <CopyButton value={value} label={t('Copy :label', { label })} />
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
                    {t('AI can reply')}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                    {t(
                        'When on, your AI gateway can send text replies through the MCP key, labelled “AI assistant”. When off, it can only read.',
                    )}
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
