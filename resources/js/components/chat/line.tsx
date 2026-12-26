import { cn } from '@/lib/utils';
import { statusLabel, statusTone } from '@/lib/chat';
import type { Device, DeviceStatus, LineColor } from '@/types/chat';
import { t } from '@/lib/i18n';

/** A small dot in a line's colour. */
export function LineDot({
    color,
    className,
}: {
    color: LineColor;
    className?: string;
}) {
    return (
        <span
            data-line={color}
            aria-hidden
            className={cn(
                'inline-block size-2 shrink-0 rounded-full bg-(--line)',
                className,
            )}
        />
    );
}

/** A line's dot and name, used wherever a conversation says which line it came through. */
export function LineChip({
    device,
    className,
}: {
    device: Pick<Device, 'name' | 'color'>;
    className?: string;
}) {
    return (
        <span
            data-line={device.color}
            className={cn(
                'inline-flex max-w-full min-w-0 items-center gap-1.5 text-xs text-muted-foreground',
                className,
            )}
        >
            <span className="size-[7px] shrink-0 rounded-full bg-(--line)" />
            <span className="truncate">{device.name}</span>
        </span>
    );
}

const toneClass = {
    ok: 'bg-ok',
    wait: 'bg-lamp animate-pulse',
    off: 'bg-muted-foreground/50',
};

export function StatusPill({
    status,
    dropped = false,
    className,
}: {
    status: DeviceStatus;
    /** A number that was linked and has gone off: say so, not "Not linked". */
    dropped?: boolean;
    className?: string;
}) {
    const tone = dropped ? 'off' : statusTone(status);

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 text-xs font-medium',
                dropped
                    ? 'text-destructive'
                    : tone === 'off'
                      ? 'text-muted-foreground'
                      : 'text-foreground/80',
                className,
            )}
        >
            <span
                className={cn(
                    'size-1.5 rounded-full',
                    dropped ? 'bg-destructive' : toneClass[tone],
                )}
            />
            {dropped ? t('Disconnected') : statusLabel[status]}
        </span>
    );
}
