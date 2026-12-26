import { Link, router } from '@inertiajs/react';
import { Clock3, FileText, Lock, TriangleAlert } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Device, ReplyInfo } from '@/types/chat';
import { t } from '@/lib/i18n';

/** Whether an official WhatsApp line may no longer answer freely: 24 hours after the customer last wrote. */
export function useWindowClosed(info: ReplyInfo): boolean {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30_000);

        return () => clearInterval(timer);
    }, []);

    return info.reply_until !== null && Date.parse(info.reply_until) <= now;
}

/** Stands where the reply box was while nobody can reply, with the way out. */
export function ReplyBlocked({
    device,
    conversationId,
    only,
    onNote,
}: {
    device: Device | undefined;
    conversationId: number;
    only: string[];
    onNote: () => void;
}) {
    const [choosing, setChoosing] = useState(false);
    const off = device?.status !== 'open';
    const byQr = !device || device.channel === 'whatsapp';

    return (
        <div
            className={cn(
                'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border px-3.5 py-2.5 text-sm',
                off
                    ? 'border-destructive/25 bg-destructive/[0.05]'
                    : 'bg-foreground/[0.03]',
            )}
        >
            {off ? (
                <TriangleAlert className="size-4 shrink-0 text-destructive" />
            ) : (
                <Clock3 className="size-4 shrink-0 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-[1_1_12rem]">
                <span className="font-medium">
                    {off
                        ? t(':name is disconnected.', {
                              name: device?.name ?? t('This line'),
                          })
                        : t('24 hours have passed since they last wrote.')}
                </span>{' '}
                <span className="text-muted-foreground">
                    {off
                        ? byQr
                            ? t('Scan its QR code again to reply.')
                            : device.last_error
                        : t('WhatsApp only takes an approved template now.')}
                </span>
            </span>
            <span className="flex shrink-0 gap-1.5">
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7"
                    onClick={onNote}
                >
                    <Lock />
                    {t('Write a note')}
                </Button>
                {off ? (
                    <Button asChild variant="outline" size="sm" className="h-7">
                        <Link href="/settings/lines">{t('Open lines')}</Link>
                    </Button>
                ) : (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7"
                        onClick={() => setChoosing(true)}
                    >
                        <FileText />
                        {t('Choose a template')}
                    </Button>
                )}
            </span>
            {choosing && (
                <TemplateDialog
                    conversationId={conversationId}
                    only={only}
                    onClose={() => setChoosing(false)}
                />
            )}
        </div>
    );
}

type Template = {
    id: string;
    name: string;
    language: string;
    body: string;
    fields: string[];
};

function TemplateDialog({
    conversationId,
    only,
    onClose,
}: {
    conversationId: number;
    only: string[];
    onClose: () => void;
}) {
    const [templates, setTemplates] = useState<Template[] | null>(null);
    const [picked, setPicked] = useState<Template | null>(null);
    const [values, setValues] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let stop = false;
        api<{ templates: Template[] }>(
            `/conversations/${conversationId}/templates`,
        )
            .then((r) => !stop && setTemplates(r.templates))
            .catch((e: Error) => !stop && setError(e.message));

        return () => {
            stop = true;
        };
    }, [conversationId]);

    const preview = picked?.body.replace(
        /\{\{\s*(\w+)\s*\}\}/g,
        (all, name: string) => values[picked.fields.indexOf(name)] || all,
    );

    const send = async () => {
        if (!picked) {
            return;
        }

        setBusy(true);
        setError(null);

        try {
            await api(`/conversations/${conversationId}/templates`, 'POST', {
                template_id: picked.id,
                values,
            });
            router.reload({ only });
            onClose();
        } catch (e) {
            setError((e as Error).message);
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto lg:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {picked ? picked.name : t('Choose a template')}
                    </DialogTitle>
                    <DialogDescription>
                        {picked
                            ? t(
                                  'Meta may charge for this message. Once they answer, you can write freely for 24 hours.',
                              )
                            : t(
                                  'Text templates Meta has approved for this account. Make new ones in WhatsApp Manager.',
                              )}
                    </DialogDescription>
                </DialogHeader>

                {picked ? (
                    <div className="grid gap-4">
                        {picked.fields.map((f, i) => (
                            <div key={f} className="grid gap-1.5">
                                <Label htmlFor={`template-${f}`}>
                                    {/^\d+$/.test(f) ? t('Field :f', { f }) : f}
                                </Label>
                                <Input
                                    id={`template-${f}`}
                                    autoFocus={i === 0}
                                    value={values[i] ?? ''}
                                    onChange={(e) =>
                                        setValues(
                                            values.map((v, k) =>
                                                k === i ? e.target.value : v,
                                            ),
                                        )
                                    }
                                />
                            </div>
                        ))}
                        <p className="rounded-xl bg-bubble-out px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap">
                            {preview}
                        </p>
                    </div>
                ) : templates === null ? (
                    !error && (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            {t('Asking Meta for the templates…')}
                        </p>
                    )
                ) : templates.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                        {t('No approved text template yet.')}
                    </p>
                ) : (
                    <ul className="-mx-2 grid gap-0.5">
                        {templates.map((t) => (
                            <li key={t.id}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPicked(t);
                                        setValues(t.fields.map(() => ''));
                                    }}
                                    className="w-full rounded-lg px-2 py-2 text-left hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                    <span className="flex items-baseline gap-2 text-sm font-medium">
                                        {t.name}
                                        <span className="text-2xs font-normal text-muted-foreground">
                                            {t.language}
                                        </span>
                                    </span>
                                    <span className="line-clamp-2 text-xs text-muted-foreground">
                                        {t.body}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}

                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}

                {picked && (
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                                setPicked(null);
                                setError(null);
                            }}
                        >
                            {t('Back')}
                        </Button>
                        <Button
                            type="button"
                            disabled={busy || values.some((v) => !v.trim())}
                            onClick={() => void send()}
                        >
                            {t('Send template')}
                        </Button>
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
}

/** Who a reply by email goes to, so nobody in copy is a surprise. */
export function ReplyRecipients({ info }: { info: ReplyInfo }) {
    if (!info.reply_to) {
        return null;
    }

    const { to, cc } = info.reply_to;

    return (
        <p className="mb-1.5 px-2 text-xs break-words text-muted-foreground">
            {t('To')}{' '}
            <span className="text-foreground/80">{to ?? t('nobody')}</span>
            {cc.length > 0 && (
                <>
                    {' '}
                    {t('Cc')}{' '}
                    <span className="text-foreground/80">{cc.join(', ')}</span>
                </>
            )}
        </p>
    );
}
