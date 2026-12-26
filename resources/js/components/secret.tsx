import { usePage } from '@inertiajs/react';
import { Check, Copy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { t } from '@/lib/i18n';

export type Secret = {
    kind: 'mcp' | 'token' | 'invite';
    value: string;
    name?: string;
};

/** A key or token the server flashed once, right after making it. */
export function useFlashSecret(): [Secret | null, () => void] {
    const flash = usePage().flash as { secret?: Secret } | undefined;
    const [secret, setSecret] = useState<Secret | null>(null);

    useEffect(() => {
        if (flash?.secret) {
            setSecret(flash.secret);
        }
    }, [flash?.secret]);

    return [secret, () => setSecret(null)];
}

export function CopyButton({ value, label }: { value: string; label: string }) {
    const [done, setDone] = useState(false);

    return (
        <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label={label}
            onClick={() => {
                void navigator.clipboard.writeText(value).then(() => {
                    setDone(true);
                    setTimeout(() => setDone(false), 1400);
                });
            }}
        >
            <AnimatePresence mode="wait" initial={false}>
                <motion.span
                    key={done ? 'done' : 'copy'}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.12 }}
                >
                    {done ? (
                        <Check className="size-4 text-(--line-moss)" />
                    ) : (
                        <Copy className="size-4" />
                    )}
                </motion.span>
            </AnimatePresence>
        </Button>
    );
}

export function SecretDialog({
    secret,
    onClose,
}: {
    secret: Secret | null;
    onClose: () => void;
}) {
    return (
        <Dialog open={secret !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="lg:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {secret?.kind === 'mcp'
                            ? t('New MCP key')
                            : secret?.kind === 'invite'
                              ? t('Invite link for :name', {
                                    name: secret.name,
                                })
                              : t('Token “:name”', { name: secret?.name })}
                    </DialogTitle>
                    <DialogDescription>
                        {secret?.kind === 'invite'
                            ? t(
                                  'Copy it now and send it to them yourself. It works once, for 7 days, and will not be shown again.',
                              )
                            : t(
                                  'Copy it now. It will not be shown again; Sahut keeps only its hash.',
                              )}
                        {secret?.kind === 'mcp' &&
                            ` ${t('Paste it in your AI gateway or MCP client as the API key.')}`}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-2 rounded-lg border bg-foreground/[0.04] py-1 pr-1 pl-3">
                    <code className="min-w-0 flex-1 truncate font-mono text-sm select-all">
                        {secret?.value}
                    </code>
                    {secret && (
                        <CopyButton value={secret.value} label={t('Copy')} />
                    )}
                </div>
                <DialogFooter>
                    <Button onClick={onClose}>{t('I have copied it')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
