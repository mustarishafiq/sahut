import { cn } from '@/lib/utils';
import { statusLabel, statusTone } from '@/lib/chat';
import type { Device, DeviceStatus, LineColor } from '@/types/chat';

/** A small dot in a number's colour. */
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

/** The number's name in its colour, used wherever a conversation says which number it came through. */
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
                'inline-flex max-w-full items-center gap-1.5 rounded-full bg-(--line-soft) py-0.5 pr-2 pl-1.5 text-2xs font-medium text-(--line)',
                className,
            )}
        >
            <span className="size-1.5 shrink-0 rounded-full bg-(--line)" />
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
            {dropped ? 'Disconnected' : statusLabel[status]}
        </span>
    );
}
