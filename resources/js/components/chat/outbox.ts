import { router } from '@inertiajs/react';
import { useMemo, useSyncExternalStore } from 'react';
import type { Bubble } from '@/types/chat';
import { t } from '@/lib/i18n';

/**
 * Replies on their way out. Enter puts a reply here and clears the box at once; the reply shows in the
 * thread with a clock while the server hands it to WhatsApp, one at a time so they arrive in order.
 * A failed reply stays, marked "Not sent", until someone sends it again or removes it: never retried on
 * its own, since a timeout may still have been delivered.
 */
export type OutgoingReply = {
    key: number;
    conversationId: number;
    text: string;
    file: File | null;
    /** The file is a recording from the reply box: it goes out as a voice note. */
    voice: boolean;
    /** The message this reply quotes. */
    quote: Quote | null;
    preview: string | null;
    at: string;
    state: 'waiting' | 'sending' | 'failed';
    error: string | null;
};

/** A message a reply answers: shown above the reply box, then quoted above the reply in WhatsApp. */
export type Quote = { id: number; sender: string | null; text: string };

let items: OutgoingReply[] = [];
let nextKey = 1;
const listeners = new Set<() => void>();

const set = (next: OutgoingReply[]) => {
    items = next;
    listeners.forEach((l) => l());
};
const patch = (key: number, change: Partial<OutgoingReply>) =>
    set(items.map((i) => (i.key === key ? { ...i, ...change } : i)));
const subscribe = (l: () => void) => {
    listeners.add(l);

    return () => listeners.delete(l);
};

/** Replies still going out (or failed) in one chat, oldest first. */
export function useOutbox(conversationId: number): OutgoingReply[] {
    const all = useSyncExternalStore(subscribe, () => items);

    return useMemo(
        () => all.filter((i) => i.conversationId === conversationId),
        [all, conversationId],
    );
}

export function queueReply(
    conversationId: number,
    text: string,
    file: File | null,
    quote: Quote | null = null,
    voice = false,
): void {
    set([
        ...items,
        {
            key: nextKey++,
            conversationId,
            text,
            file,
            voice,
            quote,
            preview:
                file?.type.startsWith('image/') ||
                file?.type.startsWith('audio/')
                    ? URL.createObjectURL(file)
                    : null,
            at: new Date().toISOString(),
            state: 'waiting',
            error: null,
        },
    ]);
    void pump();
}

/** Send a failed reply again: only when someone asks for it. */
export function resendReply(key: number): void {
    patch(key, { state: 'waiting', error: null, at: new Date().toISOString() });
    void pump();
}

export function dropReply(key: number): void {
    const item = items.find((i) => i.key === key);

    if (item?.preview) {
        URL.revokeObjectURL(item.preview);
    }

    set(items.filter((i) => i.key !== key));
}

/** A reply going out, drawn like a message in the thread (negative id, so it never meets a real one). */
export function asBubble(r: OutgoingReply, sender: string): Bubble {
    const type = r.file
        ? r.file.type.startsWith('image/')
            ? 'image'
            : r.file.type.startsWith('audio/')
              ? 'audio'
              : 'document'
        : 'text';

    return {
        id: -r.key,
        from_me: true,
        type,
        body: r.text || null,
        quoted: r.quote?.text ?? null,
        sender,
        media: r.file
            ? {
                  url: r.preview,
                  mime: r.file.type || null,
                  name: r.file.name,
                  size: r.file.size,
              }
            : null,
        email: null,
        reactions: [],
        quotable: false,
        status: r.state === 'failed' ? 'failed' : 'pending',
        error: r.error,
        at: r.at,
    };
}

let busy = false;

async function pump(): Promise<void> {
    if (busy) {
        return;
    }

    busy = true;

    try {
        let next: OutgoingReply | undefined;

        while ((next = items.find((i) => i.state === 'waiting'))) {
            patch(next.key, { state: 'sending' });
            const error = await post(next);

            if (error) {
                patch(next.key, { state: 'failed', error });
                continue;
            }

            await refresh();
            dropReply(next.key);
        }
    } finally {
        busy = false;
    }
}

async function post(r: OutgoingReply): Promise<string | null> {
    const body = new FormData();
    body.append('text', r.text);

    if (r.file) {
        body.append('file', r.file);
    }

    if (r.voice) {
        body.append('voice', '1');
    }

    if (r.quote) {
        body.append('quote_id', String(r.quote.id));
    }

    try {
        const res = await fetch(`/conversations/${r.conversationId}/messages`, {
            method: 'POST',
            body,
            headers: {
                Accept: 'application/json',
                'X-XSRF-TOKEN': xsrfToken(),
                'X-Requested-With': 'XMLHttpRequest',
            },
            credentials: 'same-origin',
        });

        if (res.ok) {
            return null;
        }

        const data = (await res.json().catch(() => ({}))) as {
            message?: string;
            errors?: Record<string, string[]>;
        };

        if (res.status === 419) {
            return t('Your session expired. Reload the page, then send again.');
        }

        return (
            data.errors?.text?.[0] ??
            data.errors?.file?.[0] ??
            data.message ??
            t('Sahut answered :status.', { status: res.status })
        );
    } catch {
        return t(
            'Could not reach Sahut. Check the chat before sending again: it may have gone through.',
        );
    }
}

/** Bring the sent reply into the Inbox, then let the placeholder go, so nothing blinks. */
function refresh(): Promise<void> {
    if (!window.location.pathname.startsWith('/inbox')) {
        return Promise.resolve();
    }

    return new Promise((resolve) =>
        router.reload({
            only: ['conversations', 'counts', 'active', 'unreadTotal'],
            onFinish: () => resolve(),
        }),
    );
}

function xsrfToken(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : '';
}

/* The message being replied to, per chat: set from a bubble's Reply button, read by the reply box. */
let quoting: Record<number, Quote | undefined> = {};
const quoteListeners = new Set<() => void>();

export function quoteMessage(
    conversationId: number,
    quote: Quote | null,
): void {
    quoting = { ...quoting, [conversationId]: quote ?? undefined };
    quoteListeners.forEach((l) => l());
}

export function useQuote(conversationId: number): Quote | null {
    return useSyncExternalStore(
        (l) => {
            quoteListeners.add(l);

            return () => quoteListeners.delete(l);
        },
        () => quoting[conversationId] ?? null,
    );
}

/** A message as a quote: its text, or what it is when it has none. */
export function quoteOf(m: Bubble): Quote {
    const labels: Record<string, string> = {
        image: t('Photo'),
        video: t('Video'),
        gif: 'GIF',
        audio: t('Voice note'),
        document: m.media?.name ?? t('Document'),
        sticker: t('Sticker'),
        location: t('Location'),
        contact: t('Contact'),
    };

    return {
        id: m.id,
        sender: m.from_me ? t('You') : m.sender,
        text: m.body ?? labels[m.type] ?? t('Message'),
    };
}
