import { useForm } from '@inertiajs/react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import type { RequesterProfile } from '@/types/chat';

/**
 * What the team keeps about a customer. Saved by phone number or email address,
 * so it shows on every line they write to.
 */
export function CustomerForm({
    conversationId,
    fallbackName,
    profile,
    only,
    onDone,
}: {
    /** Any of their chats. */
    conversationId: number;
    /** The name WhatsApp or the email gave. */
    fallbackName: string;
    profile: RequesterProfile | null;
    only?: string[];
    onDone: () => void;
}) {
    const form = useForm({
        name: profile?.name ?? '',
        company: profile?.company ?? '',
        address: profile?.address ?? '',
        note: profile?.note ?? '',
    });
    const fields = [
        ['name', t('Name'), fallbackName, 120],
        ['company', t('Company'), t('Shop or company name'), 120],
        ['address', t('Address'), t('Where to send things'), 300],
    ] as const;

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                form.put(`/conversations/${conversationId}/requester`, {
                    preserveScroll: true,
                    preserveState: true,
                    ...(only ? { only } : {}),
                    onSuccess: onDone,
                });
            }}
            className="grid gap-3"
        >
            {fields.map(([key, label, placeholder, max]) => (
                <label key={key} className="grid gap-1">
                    <span className="text-xs font-medium">{label}</span>
                    <Input
                        value={form.data[key]}
                        onChange={(e) => form.setData(key, e.target.value)}
                        placeholder={placeholder}
                        maxLength={max}
                        autoFocus={key === 'name'}
                    />
                    <InputError message={form.errors[key]} />
                </label>
            ))}
            <label className="grid gap-1">
                <span className="text-xs font-medium">{t('Keep in mind')}</span>
                <textarea
                    value={form.data.note}
                    onChange={(e) => form.setData('note', e.target.value)}
                    rows={3}
                    maxLength={2000}
                    placeholder={t(
                        'Pays by transfer. Prefers a call after 2pm.',
                    )}
                    className="rounded-md border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/15 focus-visible:outline-none max-md:text-base"
                />
                <InputError message={form.errors.note} />
            </label>
            <div className="flex justify-end gap-2">
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onDone}
                >
                    {t('Cancel')}
                </Button>
                <Button type="submit" size="sm" disabled={form.processing}>
                    {t('Save')}
                </Button>
            </div>
        </form>
    );
}
