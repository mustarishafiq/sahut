import { router, useForm } from '@inertiajs/react';
import {
    BellRing,
    CircleCheck,
    MessageCircle,
    Send,
    Server,
    TriangleAlert,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import AlertController from '@/actions/App/Http/Controllers/AlertController';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clockTime, formatPhone, listTime } from '@/lib/chat';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AlertSettings, LineAlertRow } from '@/types/chat';

const ease = [0.2, 0.8, 0.2, 1] as const;

/** How many recent alerts show before "Show all". */
const RECENT = 3;

const kindIcon = {
    offline: TriangleAlert,
    online: CircleCheck,
    gateway_down: Server,
    gateway_up: Server,
    test: BellRing,
};

/** Where alerts about lines going off are sent, and what was sent lately. */
export function Alerts({ alerts }: { alerts: AlertSettings }) {
    const [editing, setEditing] = useState(false);
    const [testing, setTesting] = useState(false);
    const [all, setAll] = useState(false);
    const telegram =
        !!alerts.telegram_chat_id && alerts.telegram_token !== 'none';
    const ready = !!alerts.it_whatsapp || telegram;
    const recent = all ? alerts.recent : alerts.recent.slice(0, RECENT);

    return (
        <section className="overflow-hidden rounded-2xl border bg-card">
            <div className="px-4 pt-4 sm:px-5">
                <h2 className="text-lg leading-snug font-semibold">
                    {t('Disconnected line alerts')}
                </h2>
                <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                    {t(
                        'You are told when a line is off for more than :minutes minutes, and when it is back.',
                        { minutes: alerts.grace_minutes },
                    )}
                </p>
            </div>
            <dl className="mt-3 divide-y border-y text-[0.9375rem]">
                {(
                    [
                        [
                            t('WhatsApp'),
                            alerts.it_whatsapp &&
                                (alerts.it_whatsapp.includes('@')
                                    ? t('a WhatsApp group')
                                    : formatPhone(alerts.it_whatsapp)),
                        ],
                        [t('Telegram'), telegram && alerts.telegram_chat_id],
                    ] as const
                ).map(([what, where]) => (
                    <div
                        key={what}
                        className="flex min-h-12 items-center justify-between gap-4 px-4 sm:px-5"
                    >
                        <dt className="font-medium">{what}</dt>
                        <dd
                            className={cn(
                                'min-w-0 truncate tabular-nums',
                                !where && 'text-muted-foreground',
                            )}
                        >
                            {where || t('Not set up')}
                        </dd>
                    </div>
                ))}
            </dl>
            <div className="flex flex-wrap gap-2 px-4 py-4 sm:px-5">
                <Button
                    variant={ready ? 'outline' : 'default'}
                    className="h-11 max-sm:flex-1 lg:h-9"
                    onClick={() => setEditing(true)}
                >
                    {ready ? t('Change') : t('Set up alerts')}
                </Button>
                {ready && (
                    <Button
                        variant="outline"
                        className="h-11 max-sm:flex-1 lg:h-9"
                        disabled={testing}
                        onClick={() =>
                            router.post(
                                AlertController.test.url(),
                                {},
                                {
                                    preserveScroll: true,
                                    onStart: () => setTesting(true),
                                    onFinish: () => setTesting(false),
                                },
                            )
                        }
                    >
                        <Send className={cn(testing && 'animate-pulse')} />
                        {testing ? t('Sending…') : t('Send test')}
                    </Button>
                )}
            </div>

            {recent.length > 0 && (
                <>
                    <h3 className="border-t px-4 pt-4 pb-1 font-semibold sm:px-5">
                        {t('Recent alerts')}
                    </h3>
                    <ul className="divide-y">
                        <AnimatePresence initial={false}>
                            {recent.map((a) => (
                                <AlertRow key={a.id} alert={a} />
                            ))}
                        </AnimatePresence>
                    </ul>
                    {alerts.recent.length > recent.length && (
                        <button
                            type="button"
                            onClick={() => setAll(true)}
                            className="h-12 w-full border-t text-[0.9375rem] font-medium text-primary transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                        >
                            {t('Show all :count', {
                                count: alerts.recent.length,
                            })}
                        </button>
                    )}
                </>
            )}

            <Dialog open={editing} onOpenChange={setEditing}>
                <DialogContent className="gap-6">
                    <div className="pr-8">
                        <DialogTitle>{t('Set up alerts')}</DialogTitle>
                        <DialogDescription className="mt-1.5">
                            {t('Lines you unlink yourself are not reported.')}
                        </DialogDescription>
                    </div>
                    {editing && (
                        <AlertForm
                            alerts={alerts}
                            onDone={() => setEditing(false)}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </section>
    );
}

function AlertForm({
    alerts,
    onDone,
}: {
    alerts: AlertSettings;
    onDone: () => void;
}) {
    const form = useForm({
        it_whatsapp: alerts.it_whatsapp ?? '',
        telegram_chat_id: alerts.telegram_chat_id ?? '',
        telegram_bot_token: '',
        remove_telegram_token: false,
    });
    const tokenSaved =
        alerts.telegram_token === 'settings' &&
        !form.data.remove_telegram_token;

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                form.put(AlertController.update.url(), {
                    preserveScroll: true,
                    onSuccess: onDone,
                });
            }}
            className="min-w-0"
        >
            <ol className="space-y-5">
                <li className="flex gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-(--line-teal)/12 text-xs font-semibold text-(--line-teal)">
                        1
                    </span>
                    <div className="grid flex-1 gap-2">
                        <Label htmlFor="it-whatsapp" className="leading-snug">
                            {t('WhatsApp number or group')}
                            <span className="mt-0.5 block font-normal text-muted-foreground">
                                {t(
                                    'Sent from any line that is still connected.',
                                )}
                            </span>
                        </Label>
                        <Input
                            id="it-whatsapp"
                            value={form.data.it_whatsapp}
                            onChange={(e) =>
                                form.setData('it_whatsapp', e.target.value)
                            }
                            placeholder={t('60123456789 or 1203…@g.us')}
                            inputMode="tel"
                        />
                        <InputError message={form.errors.it_whatsapp} />
                    </div>
                </li>
                <li className="flex gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#229ed9]/12 text-xs font-semibold text-[#229ed9]">
                        2
                    </span>
                    <div className="grid flex-1 gap-2">
                        <Label htmlFor="telegram-chat" className="leading-snug">
                            {t('Telegram, when no line is connected')}
                            <span className="mt-0.5 block font-normal text-muted-foreground">
                                {t(
                                    'Also used when the WhatsApp Gateway itself is not running.',
                                )}
                            </span>
                        </Label>
                        <Input
                            id="telegram-chat"
                            value={form.data.telegram_chat_id}
                            onChange={(e) =>
                                form.setData('telegram_chat_id', e.target.value)
                            }
                            placeholder={t('Chat ID, e.g. -1001234567890')}
                        />
                        <InputError message={form.errors.telegram_chat_id} />
                        <Label
                            htmlFor="telegram-token"
                            className="mt-2 font-normal text-muted-foreground"
                        >
                            {t('Bot token, from @BotFather')}
                        </Label>
                        <div className="flex gap-2">
                            <Input
                                id="telegram-token"
                                type="password"
                                autoComplete="off"
                                value={form.data.telegram_bot_token}
                                onChange={(e) =>
                                    form.setData(
                                        'telegram_bot_token',
                                        e.target.value,
                                    )
                                }
                                placeholder={
                                    tokenSaved
                                        ? t(
                                              'Saved. Enter a new one to change it.',
                                          )
                                        : '123456789:AA…'
                                }
                            />
                            {tokenSaved && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() =>
                                        form.setData({
                                            ...form.data,
                                            telegram_bot_token: '',
                                            remove_telegram_token: true,
                                        })
                                    }
                                >
                                    {t('Remove')}
                                </Button>
                            )}
                        </div>
                        <InputError message={form.errors.telegram_bot_token} />
                        {form.data.remove_telegram_token ? (
                            <p className="text-xs text-muted-foreground">
                                {t('The token will be removed when you save.')}
                            </p>
                        ) : (
                            alerts.telegram_token === 'env' &&
                            !form.data.telegram_bot_token && (
                                <p className="text-xs text-muted-foreground">
                                    {t(
                                        'Using the token from the server settings. A token saved here is used instead.',
                                    )}
                                </p>
                            )
                        )}
                    </div>
                </li>
            </ol>

            <div className="mt-6">
                <Button
                    type="submit"
                    size="lg"
                    className="h-12 w-full lg:h-10"
                    disabled={form.processing || !form.isDirty}
                >
                    {t('Save')}
                </Button>
            </div>
        </form>
    );
}

function AlertRow({ alert }: { alert: LineAlertRow }) {
    const Icon = kindIcon[alert.kind] ?? BellRing;
    const [title, ...rest] = alert.message.split('\n');
    const bad = alert.kind === 'offline' || alert.kind === 'gateway_down';

    return (
        <motion.li
            layout
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            transition={{ duration: 0.25, ease }}
            className="flex gap-3 overflow-hidden px-4 py-3.5 sm:px-5"
        >
            <Icon
                className={cn(
                    'mt-0.5 size-4 shrink-0',
                    bad
                        ? 'text-destructive'
                        : alert.kind === 'test'
                          ? 'text-primary'
                          : 'text-ok',
                )}
            />
            <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                    <p className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium">
                        {title
                            .replace(/^\p{Extended_Pictographic}\s*/u, '')
                            .replace(/^Sahut:\s*/, '')}
                    </p>
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                        {listTime(alert.at)}
                        {listTime(alert.at).includes(':')
                            ? ''
                            : `, ${clockTime(alert.at)}`}
                    </span>
                </div>
                {rest.length > 0 && (
                    <p className="mt-0.5 line-clamp-2 text-sm whitespace-pre-line text-muted-foreground">
                        {rest.filter((l) => l.startsWith('•')).join('\n')}
                    </p>
                )}
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    {alert.channel === 'whatsapp' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-(--line-teal)/12 px-2 py-0.5 font-medium text-(--line-teal)">
                            <MessageCircle className="size-3" />
                            {t('WhatsApp from :line', {
                                line: alert.via ?? t('a line'),
                            })}
                        </span>
                    )}
                    {alert.channel === 'telegram' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#229ed9]/12 px-2 py-0.5 font-medium text-[#229ed9]">
                            <Send className="size-3" />
                            {t('Telegram')}
                        </span>
                    )}
                    {alert.channel === 'none' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 font-medium text-destructive">
                            <TriangleAlert className="size-3" />
                            {t('Not sent')}
                        </span>
                    )}
                    {alert.error && alert.channel !== 'whatsapp' && (
                        <span className="text-muted-foreground">
                            {alert.error}
                        </span>
                    )}
                </p>
            </div>
        </motion.li>
    );
}
