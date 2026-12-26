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
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clockTime, listTime } from '@/lib/chat';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AlertSettings, LineAlertRow } from '@/types/chat';

const ease = [0.2, 0.8, 0.2, 1] as const;

const kindIcon = {
    offline: TriangleAlert,
    online: CircleCheck,
    gateway_down: Server,
    gateway_up: Server,
    test: BellRing,
};

/** Where alerts about numbers going off are sent, and what was sent lately. */
export function Alerts({ alerts }: { alerts: AlertSettings }) {
    const form = useForm({
        it_whatsapp: alerts.it_whatsapp ?? '',
        telegram_chat_id: alerts.telegram_chat_id ?? '',
        telegram_bot_token: '',
        remove_telegram_token: false,
    });
    const tokenSaved =
        alerts.telegram_token === 'settings' &&
        !form.data.remove_telegram_token;
    const [testing, setTesting] = useState(false);

    return (
        <>
            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('Disconnected line alerts')}
                    description={t(
                        'When a line is disconnected for more than :minutes minutes, you are told once, and again when it reconnects. Lines you unlink yourself are not reported.',
                        { minutes: alerts.grace_minutes },
                    )}
                />
                <div className="grid gap-4">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.put(AlertController.update.url(), {
                                preserveScroll: true,
                                onSuccess: () =>
                                    form.reset(
                                        'telegram_bot_token',
                                        'remove_telegram_token',
                                    ),
                            });
                        }}
                        className="min-w-0 rounded-2xl border bg-card p-5"
                    >
                        <ol className="space-y-5">
                            <li className="flex gap-3">
                                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-(--line-teal)/12 text-xs font-semibold text-(--line-teal)">
                                    1
                                </span>
                                <div className="grid flex-1 gap-2">
                                    <Label
                                        htmlFor="it-whatsapp"
                                        className="leading-snug"
                                    >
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
                                            form.setData(
                                                'it_whatsapp',
                                                e.target.value,
                                            )
                                        }
                                        placeholder={t(
                                            '60123456789 or 1203…@g.us',
                                        )}
                                        inputMode="tel"
                                    />
                                    <InputError
                                        message={form.errors.it_whatsapp}
                                    />
                                </div>
                            </li>
                            <li className="flex gap-3">
                                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#229ed9]/12 text-xs font-semibold text-[#229ed9]">
                                    2
                                </span>
                                <div className="grid flex-1 gap-2">
                                    <Label
                                        htmlFor="telegram-chat"
                                        className="leading-snug"
                                    >
                                        {t(
                                            'Telegram, when no line is connected',
                                        )}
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
                                            form.setData(
                                                'telegram_chat_id',
                                                e.target.value,
                                            )
                                        }
                                        placeholder={t(
                                            'Chat ID, e.g. -1001234567890',
                                        )}
                                    />
                                    <InputError
                                        message={form.errors.telegram_chat_id}
                                    />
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
                                    <InputError
                                        message={form.errors.telegram_bot_token}
                                    />
                                    {form.data.remove_telegram_token ? (
                                        <p className="text-xs text-muted-foreground">
                                            {t(
                                                'The token will be removed when you save.',
                                            )}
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

                        <div className="mt-6 flex flex-wrap justify-end gap-2 border-t pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={testing || form.isDirty}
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
                                <Send
                                    className={cn(testing && 'animate-pulse')}
                                />
                                {testing ? t('Sending…') : t('Send test')}
                            </Button>
                            <Button
                                type="submit"
                                disabled={form.processing || !form.isDirty}
                            >
                                {t('Save')}
                            </Button>
                        </div>
                    </form>

                    <div className="min-w-0 rounded-2xl border bg-card">
                        <h3 className="border-b px-5 py-3.5 text-sm font-semibold">
                            {t('Recent alerts')}
                        </h3>
                        {alerts.recent.length === 0 ? (
                            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                                {t(
                                    'No alerts yet. Send a test to make sure they arrive.',
                                )}
                            </p>
                        ) : (
                            <ul className="divide-y">
                                <AnimatePresence initial={false}>
                                    {alerts.recent.map((a) => (
                                        <AlertRow key={a.id} alert={a} />
                                    ))}
                                </AnimatePresence>
                            </ul>
                        )}
                    </div>
                </div>
            </div>
        </>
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
            className="flex gap-3 overflow-hidden px-5 py-3.5"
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
                    <p className="min-w-0 flex-1 truncate text-sm font-medium">
                        {title
                            .replace(/^\p{Extended_Pictographic}\s*/u, '')
                            .replace(/^Sahut:\s*/, '')}
                    </p>
                    <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                        {listTime(alert.at)}
                        {listTime(alert.at).includes(':')
                            ? ''
                            : `, ${clockTime(alert.at)}`}
                    </span>
                </div>
                {rest.length > 0 && (
                    <p className="mt-0.5 line-clamp-2 text-xs whitespace-pre-line text-muted-foreground">
                        {rest.filter((l) => l.startsWith('•')).join('\n')}
                    </p>
                )}
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs">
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
