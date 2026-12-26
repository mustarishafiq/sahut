import { useForm } from '@inertiajs/react';
import { TriangleAlert } from 'lucide-react';
import { CopyId } from '@/components/chat/copy-id';
import InputError from '@/components/input-error';
import { kinds } from '@/components/lines/kinds';
import { NamePlate } from '@/components/lines/name-plate';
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
import { cn } from '@/lib/utils';
import type { Channel, Device, LineColor } from '@/types/chat';
import { t } from '@/lib/i18n';

export type Webhook = { url: string; token: string };

type Provider = 'gmail' | 'imap' | 'microsoft';

type Fields = {
    channel: Channel;
    name: string;
    color: LineColor;
    external_id: string;
    waba_id: string;
    token: string;
    app_secret: string;
    provider: Provider;
    sender_name: string;
    username: string;
    password: string;
    imap_host: string;
    imap_port: string;
    smtp_host: string;
    smtp_port: string;
    tenant_id: string;
    client_id: string;
    client_secret: string;
};

const about: Record<Channel, string> = {
    whatsapp: t(
        'Next you get a QR code. On the phone that holds the number, open WhatsApp › Settings › Linked devices › Link a device, and scan it.',
    ),
    whatsapp_cloud: t(
        'The IDs and secrets are in the Meta app, under WhatsApp › API setup and App settings › Basic.',
    ),
    email: t(
        'New emails in the inbox come in as chats, and replies go out from its address. Emails already there are left out.',
    ),
};

const providers: { key: Provider; label: string }[] = [
    { key: 'gmail', label: t('Gmail') },
    { key: 'imap', label: t('Mail hosting') },
    { key: 'microsoft', label: t('Microsoft 365') },
];

const help: Record<Provider, string> = {
    gmail: t(
        'Turn on 2-Step Verification for this Google account, then make an app password at myaccount.google.com/apppasswords.',
    ),
    imap: t(
        "Your host lists these servers, in cPanel under Email accounts › Connect devices. Often both are mail.yourdomain.com. The mailbox's own password works.",
    ),
    microsoft: t(
        'In Microsoft Entra, register an app, add the application permissions Mail.Read and Mail.Send, and grant admin consent. Limit the app to this mailbox, as these permissions cover every mailbox otherwise.',
    ),
};

/** Add a line of any kind, or change how an official number or a mailbox is connected. */
export function ConnectDialog({
    target,
    colors,
    colorNames,
    defaultColor,
    webhook,
    onClose,
}: {
    target: Device | 'new';
    colors: LineColor[];
    colorNames: Record<LineColor, string>;
    defaultColor: LineColor;
    webhook: Webhook | null;
    onClose: () => void;
}) {
    const line = target === 'new' ? null : target;
    const c = line?.connection;
    const form = useForm<Fields>({
        channel: line?.channel ?? 'whatsapp',
        name: line?.name ?? '',
        color: line?.color ?? defaultColor,
        external_id: c?.external_id ?? '',
        waba_id: c?.waba_id ?? '',
        token: '',
        app_secret: '',
        provider: c?.provider ?? 'gmail',
        sender_name: c?.sender_name ?? '',
        username: c?.username && c.username !== c.external_id ? c.username : '',
        password: '',
        imap_host: c?.imap_host ?? '',
        imap_port: String(c?.imap_port ?? 993),
        smtp_host: c?.smtp_host ?? '',
        smtp_port: String(c?.smtp_port ?? 465),
        tenant_id: c?.tenant_id ?? '',
        client_id: c?.client_id ?? '',
        client_secret: '',
    });
    const errors = form.errors as typeof form.errors & { connection?: string };
    const channel = form.data.channel;
    const cloud = channel === 'whatsapp_cloud';
    const provider = form.data.provider;
    const saved = line !== null && (cloud || provider === c?.provider);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: onClose };

        if (line) {
            form.put(`/lines/${line.id}/connection`, options);
        } else if (channel === 'whatsapp') {
            form.transform(({ name, color }) => ({ name, color }) as Fields);
            form.post('/lines', options);
        } else {
            form.transform((data) => data);
            form.post('/lines/connected', options);
        }
    };

    // The name and colour stay; what was typed for another kind of line must not go along.
    const pickKind = (next: Channel) => {
        form.clearErrors();
        form.setData({
            ...form.data,
            channel: next,
            external_id: '',
            token: '',
            app_secret: '',
            password: '',
            client_secret: '',
        });
    };

    const field = (
        key: keyof Fields,
        label: string,
        props: React.ComponentProps<typeof Input> & { hint?: string } = {},
    ) => {
        const { hint, ...input } = props;

        return (
            <div className="grid content-start gap-1.5">
                <Label htmlFor={`connect-${key}`}>{label}</Label>
                <Input
                    id={`connect-${key}`}
                    value={form.data[key]}
                    onChange={(e) => form.setData(key, e.target.value)}
                    autoComplete="off"
                    {...input}
                />
                {hint && (
                    <p className="text-xs text-muted-foreground">{hint}</p>
                )}
                <InputError message={form.errors[key]} />
            </div>
        );
    };
    const secret = (key: keyof Fields, label: string) =>
        field(key, label, {
            type: 'password',
            autoComplete: 'new-password',
            placeholder: saved
                ? t('Saved. Leave blank to keep it.')
                : undefined,
        });

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            {/* Held at the top, so picking another kind never moves what is under the pointer. */}
            <DialogContent
                className={cn(
                    'flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 lg:top-[6dvh] lg:translate-y-0',
                    'lg:max-w-xl',
                )}
            >
                <form
                    onSubmit={submit}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    {line ? (
                        <DialogHeader className="border-b px-6 py-5 pr-12 text-left">
                            <DialogTitle>
                                {t('Connection of :name', { name: line.name })}
                            </DialogTitle>
                            <DialogDescription>
                                {about[channel]}
                            </DialogDescription>
                        </DialogHeader>
                    ) : (
                        <NamePlate
                            title={t('Add line')}
                            description={t(
                                'Name the line, pick its colour and say where its messages come from.',
                            )}
                            name={form.data.name}
                            color={form.data.color}
                            colors={colors}
                            colorNames={colorNames}
                            error={form.errors.name}
                            onName={(name) => form.setData('name', name)}
                            onColor={(color) => form.setData('color', color)}
                        />
                    )}

                    <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-6 py-5">
                        {!line && (
                            <>
                                <fieldset>
                                    <legend className="mb-2 text-sm font-medium">
                                        {t('Where its messages come from')}
                                    </legend>
                                    <div className="grid grid-cols-3 gap-2">
                                        {kinds.map(
                                            ({
                                                key,
                                                icon: Icon,
                                                title,
                                                text,
                                            }) => (
                                                <label
                                                    key={key}
                                                    className="cursor-pointer rounded-xl border p-2.5 transition-colors hover:bg-foreground/[0.04] has-checked:border-primary has-checked:bg-primary/[0.08] has-focus-visible:ring-2 has-focus-visible:ring-ring sm:p-3"
                                                >
                                                    <input
                                                        type="radio"
                                                        name="connect-kind"
                                                        checked={
                                                            channel === key
                                                        }
                                                        onChange={() =>
                                                            pickKind(key)
                                                        }
                                                        className="peer sr-only"
                                                    />
                                                    <Icon className="size-5 text-muted-foreground peer-checked:text-primary" />
                                                    <span className="mt-2.5 block text-[0.8125rem] leading-tight font-medium sm:text-sm">
                                                        {title}
                                                    </span>
                                                    <span className="mt-1 hidden text-xs text-muted-foreground sm:block">
                                                        {text}
                                                    </span>
                                                </label>
                                            ),
                                        )}
                                    </div>
                                </fieldset>
                                <div className="grid gap-2 text-sm text-muted-foreground">
                                    <p>{about[channel]}</p>
                                    {channel === 'whatsapp' && (
                                        <p>
                                            {t(
                                                'Use it for ordinary conversations. WhatsApp may ban a number linked this way if it sends in bulk.',
                                            )}
                                        </p>
                                    )}
                                </div>
                            </>
                        )}

                        {cloud && line && webhook && (
                            <section className="grid gap-2 rounded-xl border bg-background/60 p-3.5 text-sm">
                                <p className="font-medium">
                                    {t(
                                        'Paste these in the Meta app to receive messages',
                                    )}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {t(
                                        'WhatsApp › Configuration › Webhook. Save, then subscribe to the fields “messages” and “standby”. Replies from another app on this number also need standby visibility for Sahut in Meta Business Suite › Conversation Routing.',
                                    )}
                                </p>
                                <CopyId
                                    label={t('Callback URL')}
                                    value={webhook.url}
                                    className="-ml-1.5"
                                />
                                <CopyId
                                    label={t('Verify token')}
                                    value={webhook.token}
                                    className="-ml-1.5"
                                />
                                {!webhook.url.startsWith('https://') && (
                                    <p className="flex gap-1.5 text-xs text-destructive">
                                        <TriangleAlert className="mt-px size-3.5 shrink-0" />
                                        {t(
                                            'Meta only accepts a public https address. Set APP_URL on the server first.',
                                        )}
                                    </p>
                                )}
                            </section>
                        )}

                        {cloud ? (
                            <>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    {field(
                                        'external_id',
                                        t('Phone number ID'),
                                        {
                                            inputMode: 'numeric',
                                        },
                                    )}
                                    {field(
                                        'waba_id',
                                        t('WhatsApp Business account ID'),
                                        { inputMode: 'numeric' },
                                    )}
                                </div>
                                {secret('token', t('Access token'))}
                                <p className="-mt-3 text-xs text-muted-foreground">
                                    {t(
                                        'Use a permanent token from a system user; the one on the API setup page stops after a day.',
                                    )}
                                </p>
                                {secret('app_secret', t('App secret'))}
                            </>
                        ) : channel === 'email' ? (
                            <>
                                <div
                                    role="radiogroup"
                                    aria-label={t('Where the mailbox is')}
                                    className="flex rounded-lg bg-muted p-0.5"
                                >
                                    {providers.map((p) => (
                                        <button
                                            key={p.key}
                                            type="button"
                                            role="radio"
                                            aria-checked={provider === p.key}
                                            onClick={() =>
                                                form.setData('provider', p.key)
                                            }
                                            className={cn(
                                                'flex-1 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                                provider === p.key &&
                                                    'bg-card text-foreground shadow-[0_1px_2px_rgb(16_24_36/0.08)]',
                                            )}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                                <p className="-mt-2 text-xs text-muted-foreground">
                                    {help[provider]}
                                </p>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    {field('external_id', t('Email address'), {
                                        type: 'email',
                                        placeholder: 'support@company.com',
                                    })}
                                    {field('sender_name', t('Sender name'), {
                                        placeholder:
                                            form.data.name || t('Optional'),
                                        maxLength: 100,
                                    })}
                                </div>
                                {provider === 'gmail' &&
                                    secret('password', t('App password'))}
                                {provider === 'imap' && (
                                    <>
                                        <div className="grid grid-cols-[1fr_6rem] gap-4">
                                            {field(
                                                'imap_host',
                                                t('Incoming server (IMAP)'),
                                                {
                                                    placeholder:
                                                        'mail.company.com',
                                                },
                                            )}
                                            {field('imap_port', t('Port'), {
                                                inputMode: 'numeric',
                                            })}
                                            {field(
                                                'smtp_host',
                                                t('Outgoing server (SMTP)'),
                                                {
                                                    placeholder:
                                                        'mail.company.com',
                                                },
                                            )}
                                            {field('smtp_port', t('Port'), {
                                                inputMode: 'numeric',
                                            })}
                                        </div>
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            {field('username', t('Username'), {
                                                placeholder: t(
                                                    'Same as the email address',
                                                ),
                                            })}
                                            {secret('password', t('Password'))}
                                        </div>
                                    </>
                                )}
                                {provider === 'microsoft' && (
                                    <>
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            {field('tenant_id', t('Tenant ID'))}
                                            {field('client_id', t('Client ID'))}
                                        </div>
                                        {secret(
                                            'client_secret',
                                            t('Client secret'),
                                        )}
                                    </>
                                )}
                            </>
                        ) : null}

                        {errors.connection && (
                            <p
                                role="alert"
                                className="flex gap-2 rounded-lg border border-destructive/25 bg-destructive/[0.05] px-3 py-2 text-sm"
                            >
                                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
                                {errors.connection}
                            </p>
                        )}
                    </div>

                    <DialogFooter className="flex-row justify-end border-t px-6 py-4">
                        <Button type="button" variant="ghost" onClick={onClose}>
                            {t('Cancel')}
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? t('Connecting…')
                                : line
                                  ? t('Connect')
                                  : channel === 'whatsapp'
                                    ? t('Add and show QR code')
                                    : t('Connect and add')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
