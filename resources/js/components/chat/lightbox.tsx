import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
    ChevronLeft,
    ChevronRight,
    Download,
    ExternalLink,
    LoaderCircle,
    X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { clockTime, listTime } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Bubble } from '@/types/chat';
import { t } from '@/lib/i18n';

// Which picture is open, kept outside React so any bubble can open it without threading props.
let openId: number | null = null;
const listeners = new Set<() => void>();
const setOpen = (id: number | null) => {
    openId = id;
    listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
    listeners.add(l);

    return () => listeners.delete(l);
};

/** Show a message's picture in the lightbox. */
export const openPicture = (id: number) => setOpen(id);

const isPicture = (m: Bubble) =>
    !!m.media?.url &&
    !!m.media.mime?.startsWith('image/') &&
    m.type !== 'sticker';

const ease = [0.2, 0.8, 0.2, 1] as const;

/**
 * Pictures from one chat, over the Inbox: step through them with the arrows (or ← →),
 * click a picture to see it at full size, close with Esc or a click beside it.
 */
export function Lightbox({
    messages,
    chatName,
}: {
    messages: Bubble[];
    chatName: string;
}) {
    const id = useSyncExternalStore(subscribe, () => openId);
    const pictures = useMemo(() => messages.filter(isPicture), [messages]);
    const index = pictures.findIndex((m) => m.id === id);
    const m = index >= 0 ? pictures[index] : null;
    const [zoom, setZoom] = useState(false);
    const [loaded, setLoaded] = useState<string | null>(null);

    // A chat change (or the picture leaving the list) closes it.
    useEffect(() => {
        if (id !== null && index < 0) {
            setOpen(null);
        }
    }, [id, index]);
    useEffect(() => () => setOpen(null), []);

    const go = (step: number) => {
        const next = pictures[index + step];

        if (next) {
            setZoom(false);
            setOpen(next.id);
        }
    };

    if (!m?.media?.url) {
        return null;
    }

    const url = m.media.url;
    const who = m.from_me ? (m.sender ?? t('You')) : (m.sender ?? chatName);
    const day = listTime(m.at);

    return (
        <DialogPrimitive.Root
            open
            onOpenChange={(open) => {
                if (!open) {
                    setZoom(false);
                    setOpen(null);
                }
            }}
        >
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#05080c]/88 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowLeft') {
                            go(-1);
                        } else if (e.key === 'ArrowRight') {
                            go(1);
                        }
                    }}
                    className="fixed inset-0 z-50 flex flex-col text-white outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
                >
                    <header className="flex items-center gap-3 px-4 py-3 sm:px-6">
                        <div className="min-w-0 flex-1">
                            <DialogPrimitive.Title className="truncate text-sm font-medium">
                                {who}
                            </DialogPrimitive.Title>
                            <p className="text-xs text-white/60 tabular-nums">
                                {day.includes(':')
                                    ? day
                                    : `${day}, ${clockTime(m.at)}`}
                                {pictures.length > 1 &&
                                    `, ${index + 1}/${pictures.length}`}
                            </p>
                        </div>
                        <Tool label={t('Download')} asChild>
                            <a href={url} download={m.media.name ?? true}>
                                <Download />
                            </a>
                        </Tool>
                        <Tool label={t('Open in new tab')} asChild>
                            <a href={url} target="_blank" rel="noreferrer">
                                <ExternalLink />
                            </a>
                        </Tool>
                        <DialogPrimitive.Close asChild>
                            <Tool label={t('Close')}>
                                <X />
                            </Tool>
                        </DialogPrimitive.Close>
                    </header>

                    <div
                        className={cn(
                            'relative min-h-0 flex-1',
                            zoom ? 'overflow-auto' : 'overflow-hidden',
                        )}
                        onClick={(e) => {
                            // A click beside the picture closes, as on the dimmed backdrop.
                            if (e.target === e.currentTarget) {
                                setOpen(null);
                            }
                        }}
                    >
                        {loaded !== url && (
                            <LoaderCircle className="absolute top-1/2 left-1/2 size-6 -translate-1/2 animate-spin text-white/60" />
                        )}
                        <AnimatePresence initial={false} mode="popLayout">
                            <motion.img
                                key={url}
                                src={url}
                                alt={m.body ?? m.media.name ?? t('Picture')}
                                onLoad={() => setLoaded(url)}
                                onClick={() => setZoom(!zoom)}
                                initial={{ opacity: 0, scale: 0.97 }}
                                animate={{
                                    opacity: loaded === url ? 1 : 0,
                                    scale: 1,
                                }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.18, ease }}
                                className={cn(
                                    'select-none',
                                    zoom
                                        ? 'm-auto max-w-none cursor-zoom-out'
                                        : 'absolute inset-0 m-auto max-h-full max-w-full cursor-zoom-in object-contain px-4 sm:px-20',
                                )}
                                draggable={false}
                            />
                        </AnimatePresence>

                        {index > 0 && (
                            <Side
                                label={t('Previous picture')}
                                side="left"
                                onClick={() => go(-1)}
                            >
                                <ChevronLeft />
                            </Side>
                        )}
                        {index < pictures.length - 1 && (
                            <Side
                                label={t('Next picture')}
                                side="right"
                                onClick={() => go(1)}
                            >
                                <ChevronRight />
                            </Side>
                        )}
                    </div>

                    <footer className="min-h-12 px-4 py-3 text-center sm:px-6">
                        {m.body && (
                            <p className="mx-auto line-clamp-3 max-w-2xl text-sm whitespace-pre-line text-white/90">
                                {m.body}
                            </p>
                        )}
                    </footer>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

function Tool({
    label,
    ...props
}: { label: string } & ComponentProps<typeof Button>) {
    return (
        <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            title={label}
            className="rounded-full text-white/80 hover:bg-white/10 hover:text-white"
            {...props}
        />
    );
}

function Side({
    label,
    side,
    onClick,
    children,
}: {
    label: string;
    side: 'left' | 'right';
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className={cn(
                'absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none [&_svg]:size-5',
                side === 'left' ? 'left-3 sm:left-5' : 'right-3 sm:right-5',
            )}
        >
            {children}
        </button>
    );
}
