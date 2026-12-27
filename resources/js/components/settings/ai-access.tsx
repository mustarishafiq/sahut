import { router } from '@inertiajs/react';
import { Bot, ChevronRight, KeyRound } from 'lucide-react';
import { useState } from 'react';
import ApiController from '@/actions/App/Http/Controllers/Settings/ApiController';
import { panelDanger } from '@/components/panel';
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
import { SwitchRow } from '@/components/ui/switch';
import { listTime } from '@/lib/chat';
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

const keep = { preserveScroll: true, preserveState: true } as const;

/** An AI that reads the Inbox: whether it is connected, whether it may answer, and the way to connect it. */
export function AiAccess({ mcp }: { mcp: McpSettings }) {
    const [setup, setSetup] = useState(false);
    const [confirmRevoke, setConfirmRevoke] = useState(false);
    const [busy, setBusy] = useState(false);
    const ready = mcp.has_key || mcp.env_keys > 0;
    const state = !ready
        ? t('Not connected yet')
        : mcp.key_last_used_at
          ? t('Connected, last used :time', {
                time: listTime(mcp.key_last_used_at),
            })
          : t('Key ready, not used yet');

    return (
        <section className="divide-y overflow-hidden rounded-2xl border bg-card">
            <div className="flex items-center gap-4 px-4 py-5 sm:px-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Bot className="size-6" strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                    <h2 className="text-lg leading-snug font-semibold tracking-tight">
                        {t('AI assistant')}
                    </h2>
                    <p className="text-[0.9375rem] text-muted-foreground">
                        {state}
                    </p>
                </div>
            </div>
            <SwitchRow
                className="px-4 sm:px-5"
                title={t('AI can reply')}
                hint={
                    mcp.allow_send
                        ? t('Its replies are marked “AI assistant”')
                        : t('Off: it can only read')
                }
                on={mcp.allow_send}
                disabled={busy}
                onFlip={() =>
                    router.put(
                        ApiController.updateSend.url(),
                        { allow_send: !mcp.allow_send },
                        {
                            ...keep,
                            onStart: () => setBusy(true),
                            onFinish: () => setBusy(false),
                        },
                    )
                }
            />
            <button
                type="button"
                onClick={() => setSetup(true)}
                className="flex h-14 w-full items-center gap-3 px-4 text-left text-base font-medium transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5"
            >
                <span className="flex-1">
                    {ready ? t('Key and addresses') : t('Connect an AI')}
                </span>
                <ChevronRight className="size-4 text-muted-foreground" />
            </button>

            <Dialog open={setup} onOpenChange={setSetup}>
                <DialogContent className="lg:max-w-md">
                    <div className="pr-8">
                        <DialogTitle>{t('Connect an AI')}</DialogTitle>
                        <DialogDescription className="mt-1.5 text-[0.9375rem]">
                            {t(
                                'Put these into your AI gateway or MCP client. With them it can read chats, summaries and lines.',
                            )}
                        </DialogDescription>
                    </div>
                    <dl className="divide-y">
                        <Address label={t('Base URL')} value={mcp.base_url} />
                        <Address
                            label={t('Catalog URL')}
                            value={mcp.catalog_url}
                        />
                        <div className="py-3">
                            <dt className="text-sm text-muted-foreground">
                                {t('API Key')}
                            </dt>
                            <dd className="font-medium">
                                {mcp.has_key
                                    ? t('Made. It was shown once only.')
                                    : mcp.env_keys > 0
                                      ? t('Set in .env (MCP_API_KEY)')
                                      : t('No key yet')}
                            </dd>
                        </div>
                    </dl>
                    <div>
                        <Button
                            className="h-12 w-full lg:h-10"
                            variant={mcp.has_key ? 'outline' : 'default'}
                            onClick={() =>
                                router.post(
                                    ApiController.generateKey.url(),
                                    {},
                                    {
                                        ...keep,
                                        onSuccess: () => setSetup(false),
                                    },
                                )
                            }
                        >
                            {mcp.has_key
                                ? t('Make a new key')
                                : t('Make a key')}
                        </Button>
                        {mcp.has_key && (
                            <p className="mt-2 text-sm text-muted-foreground">
                                {t('The old key stops working right away.')}
                            </p>
                        )}
                    </div>
                    {mcp.has_key && (
                        <div className="-mx-3 -mb-2">
                            <button
                                type="button"
                                className={panelDanger}
                                onClick={() => {
                                    setSetup(false);
                                    setConfirmRevoke(true);
                                }}
                            >
                                <KeyRound />
                                {t('Revoke key')}
                            </button>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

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
        </section>
    );
}

function Address({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="font-medium break-all">{value}</dd>
            </div>
            <CopyButton value={value} label={t('Copy :label', { label })} />
        </div>
    );
}
