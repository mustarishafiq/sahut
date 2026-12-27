import { statusTone } from '@/lib/chat';
import type { Device } from '@/types/chat';

/** What a line needs from you: nothing, a reconnect, a scan in progress, or a first link. */
export type LineState = 'connected' | 'down' | 'waiting' | 'unlinked';

export function lineState(device: Device): LineState {
    if (device.status === 'open') {
        return 'connected';
    }

    if (
        device.channel !== 'whatsapp' ||
        (device.phone && device.offline_since)
    ) {
        return 'down';
    }

    return statusTone(device.status) === 'wait' ? 'waiting' : 'unlinked';
}
