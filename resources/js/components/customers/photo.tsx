import { router } from '@inertiajs/react';
import { Camera } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/avatar';
import { hue } from '@/lib/chat';
import { t } from '@/lib/i18n';

/** Cut the middle square out of a picture and make it small enough to load at once. */
async function square(file: File): Promise<File> {
    const picture = await createImageBitmap(file);
    const side = Math.min(picture.width, picture.height);
    const size = Math.min(side, 512);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d')!;
    // A see-through picture would turn black as a JPEG.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size, size);
    context.drawImage(
        picture,
        (picture.width - side) / 2,
        (picture.height - side) / 2,
        side,
        side,
        0,
        0,
        size,
        size,
    );
    picture.close();
    const blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, 'image/jpeg', 0.86),
    );

    if (!blob) {
        throw new Error('toBlob');
    }

    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
}

/** The top of a customer's details: a banner made from their picture, the picture, and a way to change it. */
export function CustomerBanner({
    conversationId,
    name,
    photo,
    only,
}: {
    /** Any of their chats. */
    conversationId: number;
    name: string;
    photo: string | null;
    only?: string[];
}) {
    const input = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const url = `/conversations/${conversationId}/photo`;
    const options = {
        preserveScroll: true,
        preserveState: true,
        ...(only ? { only } : {}),
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    };

    const add = async (file: File) => {
        try {
            router.post(
                url,
                { photo: await square(file) },
                {
                    ...options,
                    forceFormData: true,
                    onError: (errors) =>
                        toast.error(Object.values(errors)[0] as string),
                },
            );
        } catch {
            toast.error(
                t('This picture cannot be opened. Try a JPG or PNG file.'),
            );
        }
    };

    return (
        <div>
            <div
                data-who
                aria-hidden
                style={{ '--who': hue(name) } as React.CSSProperties}
                className="relative h-24 overflow-hidden bg-(--who-soft)"
            >
                {photo && (
                    <img
                        src={photo}
                        alt=""
                        className="size-full scale-125 object-cover opacity-70 blur-lg"
                    />
                )}
            </div>
            <div className="relative -mt-12 grid justify-items-center gap-1.5">
                <Avatar
                    name={name}
                    photo={photo}
                    className="size-24 text-3xl ring-4 ring-card"
                />
                <input
                    ref={input}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    tabIndex={-1}
                    aria-label={t('Picture of :name', { name })}
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';

                        if (file) {
                            void add(file);
                        }
                    }}
                />
                <div className="flex items-center gap-1 text-sm font-medium text-muted-foreground">
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => input.current?.click()}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 lg:h-8"
                    >
                        <Camera className="size-4" />
                        {busy
                            ? t('Saving…')
                            : photo
                              ? t('Change picture')
                              : t('Add a picture')}
                    </button>
                    {photo && !busy && (
                        <button
                            type="button"
                            onClick={() => router.delete(url, options)}
                            className="inline-flex h-10 items-center rounded-lg px-2.5 transition-colors hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:h-8"
                        >
                            {t('Remove')}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
