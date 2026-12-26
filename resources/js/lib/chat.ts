import type { DeviceStatus } from '@/types/chat';

const locale = 'en-MY';

export function formatPhone(phone: string | null | undefined): string {
    if (!phone) {
        return '';
    }

    // Malaysian numbers read best as +60 12-345 6789; others stay as +<digits>.
    const m = phone.match(/^60(1\d)(\d{3,4})(\d{4})$/);

    return m ? `+60 ${m[1]}-${m[2]} ${m[3]}` : `+${phone}`;
}

function sameDay(a: Date, b: Date): boolean {
    return a.toDateString() === b.toDateString();
}

/** List time: 14:05 today, "Yesterday", weekday this week, else 3 Dec. */
export function listTime(iso: string | null): string {
    if (!iso) {
        return '';
    }

    const d = new Date(iso);
    const now = new Date();

    if (sameDay(d, now)) {
        return d.toLocaleTimeString(locale, {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });
    }

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);

    if (sameDay(d, yesterday)) {
        return 'Yesterday';
    }

    if (now.getTime() - d.getTime() < 6 * 864e5) {
        return d.toLocaleDateString(locale, { weekday: 'short' });
    }

    return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

/** How long ago, in words: "3 min", "2 hr", "1 day". */
export function duration(iso: string): string {
    const minutes = Math.max(
        0,
        Math.round((Date.now() - new Date(iso).getTime()) / 60000),
    );

    if (minutes < 1) {
        return 'under a minute';
    }

    if (minutes < 60) {
        return `${minutes} min`;
    }

    if (minutes < 60 * 24) {
        return `${Math.floor(minutes / 60)} hr`;
    }

    const days = Math.floor(minutes / 60 / 24);

    return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export type DayActivity = { day: Date; received: number; sent: number };

/** Hourly counts (UTC hours from the server) folded into the viewer's last `days` local days, oldest first. */
export function dailyActivity(
    hours: [string, number, number][] | undefined,
    days = 14,
): DayActivity[] {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));

    const out = Array.from({ length: days }, (_, i) => {
        const day = new Date(start);
        day.setDate(start.getDate() + i);

        return { day, received: 0, sent: 0 };
    });

    for (const [hour, received, sent] of hours ?? []) {
        const day = new Date(`${hour.replace(' ', 'T')}:00:00Z`);
        day.setHours(0, 0, 0, 0);
        const i = Math.round((day.getTime() - start.getTime()) / 864e5);

        if (i >= 0 && i < days) {
            out[i].received += received;
            out[i].sent += sent;
        }
    }

    return out;
}

export function clockTime(iso: string): string {
    return new Date(iso).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
}

export function dayLabel(iso: string): string {
    const d = new Date(iso);
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);

    if (sameDay(d, now)) {
        return 'Today';
    }

    if (sameDay(d, yesterday)) {
        return 'Yesterday';
    }

    return d.toLocaleDateString(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    });
}

export function fileSize(bytes: number | null): string {
    if (!bytes) {
        return '';
    }

    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }

    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** A stable hue (0–359) for a name, so the same person always gets the same colour. */
export function hue(name: string): number {
    let h = 0;

    for (const ch of name) {
        h = (h * 31 + ch.codePointAt(0)!) >>> 0;
    }

    return h % 360;
}

export function initials(name: string): string {
    const words = name
        .replace(/[^\p{L}\p{N} ]/gu, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (words.length === 0) {
        return '#';
    }

    return (words[0][0] + (words[1]?.[0] ?? '')).toUpperCase();
}

export const statusLabel: Record<DeviceStatus, string> = {
    open: 'Connected',
    connecting: 'Connecting…',
    reconnecting: 'Reconnecting…',
    qr: 'Waiting for scan',
    stopped: 'Stopped',
    not_linked: 'Not linked',
    logged_out: 'Unlinked from phone',
    error: 'Disconnected',
};

export type StatusTone = 'ok' | 'wait' | 'off';

export function statusTone(status: DeviceStatus): StatusTone {
    if (status === 'open') {
        return 'ok';
    }

    if (['connecting', 'reconnecting', 'qr'].includes(status)) {
        return 'wait';
    }

    return 'off';
}

function xsrfToken(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : '';
}

/** JSON request to this app (for the pairing poll), with Laravel's CSRF header. */
export async function api<T>(
    url: string,
    method = 'GET',
    body?: unknown,
): Promise<T> {
    const res = await fetch(url, {
        method,
        headers: {
            Accept: 'application/json',
            ...(body !== undefined
                ? { 'Content-Type': 'application/json' }
                : {}),
            'X-XSRF-TOKEN': xsrfToken(),
            'X-Requested-With': 'XMLHttpRequest',
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
        throw new Error(
            (data as { message?: string }).message ??
                `Request failed (${res.status}).`,
        );
    }

    return data as T;
}
