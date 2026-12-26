import { Mic, SendHorizontal, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/**
 * Voice notes from the reply box. The browser records what it can (Ogg in Firefox, WebM in Chrome and
 * Edge, MP4 in Safari); the server makes it Ogg Opus so WhatsApp shows it as a voice note.
 */

/** Longest recording: it stops and goes out at this length. */
const MAX_SECONDS = 10 * 60;

const TYPES: [string, string][] = [
    ['audio/ogg;codecs=opus', 'ogg'],
    ['audio/webm;codecs=opus', 'webm'],
    ['audio/webm', 'webm'],
    ['audio/mp4', 'm4a'],
];

export type VoiceRecorder = {
    recording: boolean;
    seconds: number;
    error: string | null;
    start: () => void;
    /** Stop and hand the recording to onRecorded. */
    send: () => void;
    /** Stop and throw the recording away. */
    cancel: () => void;
};

export function canRecord(): boolean {
    return (
        typeof window !== 'undefined' &&
        typeof window.MediaRecorder !== 'undefined' &&
        !!navigator.mediaDevices?.getUserMedia
    );
}

export function useVoiceRecorder(
    onRecorded: (file: File) => void,
): VoiceRecorder {
    const [recording, setRecording] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const recorder = useRef<MediaRecorder | null>(null);
    const keep = useRef(false);
    const done = useRef(onRecorded);

    useEffect(() => {
        done.current = onRecorded;
    }, [onRecorded]);

    /** Ends the recording in hand (the recorder's own stop, or tidying up when it never ran). */
    const close = useRef<(() => void) | null>(null);
    const busy = useRef(false);

    const finish = useCallback((send: boolean) => {
        keep.current = send;

        if (recorder.current && recorder.current.state !== 'inactive') {
            recorder.current.stop();
        } else {
            close.current?.();
        }
    }, []);

    const start = useCallback(async () => {
        if (busy.current) {
            return;
        }

        setError(null);

        if (!canRecord()) {
            setError(
                window.isSecureContext
                    ? t('This browser cannot record voice notes.')
                    : t('Voice notes need Sahut opened over https.'),
            );

            return;
        }

        busy.current = true;
        let stream: MediaStream;

        try {
            stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    channelCount: 1,
                },
            });
        } catch (e) {
            busy.current = false;
            const name = (e as DOMException).name;
            setError(
                name === 'NotAllowedError'
                    ? t(
                          'The microphone is blocked. Allow it for this site in the browser, then try again.',
                      )
                    : name === 'NotFoundError'
                      ? t('No microphone found. Plug one in, then try again.')
                      : t('Could not start the microphone.'),
            );

            return;
        }

        const [mime, ext] = TYPES.find(([t]) =>
            MediaRecorder.isTypeSupported(t),
        ) ?? ['', 'webm'];
        const chunks: Blob[] = [];
        const began = Date.now();
        let tick = 0;
        let closed = false;
        let rec: MediaRecorder | null = null;

        const end = () => {
            if (closed) {
                return;
            }

            closed = true;
            window.clearInterval(tick);
            stream.getTracks().forEach((t) => t.stop());
            recorder.current = null;
            close.current = null;
            busy.current = false;
            setRecording(false);
            setSeconds(0);

            // Under half a second is a slip of the finger, not a message.
            if (!keep.current || Date.now() - began < 500 || !chunks.length) {
                return;
            }

            const type = (rec?.mimeType || mime || 'audio/webm').split(';')[0];
            done.current(new File(chunks, `Voice note.${ext}`, { type }));
        };

        close.current = end;
        keep.current = false;

        try {
            rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {});
            rec.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    chunks.push(e.data);
                }
            };
            rec.onstop = end;
            rec.onerror = () => {
                keep.current = false;
                setError(
                    t('Recording stopped: the microphone stopped working.'),
                );
                end();
            };
            recorder.current = rec;
            rec.start(250);
        } catch {
            end();
            setError(t('Could not start recording.'));

            return;
        }

        tick = window.setInterval(() => {
            const s = Math.floor((Date.now() - began) / 1000);
            setSeconds(s);

            if (s >= MAX_SECONDS) {
                finish(true);
            }
        }, 250);
        setSeconds(0);
        setRecording(true);
    }, [finish]);

    // Leaving the chat while recording throws the recording away and frees the microphone.
    useEffect(() => () => finish(false), [finish]);

    const send = useCallback(() => finish(true), [finish]);
    const cancel = useCallback(() => finish(false), [finish]);
    const begin = useCallback(() => void start(), [start]);

    return useMemo(
        () => ({ recording, seconds, error, start: begin, send, cancel }),
        [recording, seconds, error, begin, send, cancel],
    );
}

/** The microphone button that starts a recording. */
export function MicButton({
    voice,
    disabled,
    className,
}: {
    voice: VoiceRecorder;
    disabled?: boolean;
    className?: string;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    type="button"
                    size="icon"
                    onClick={voice.start}
                    disabled={disabled}
                    aria-label={t('Record voice note')}
                    className={cn(
                        'shrink-0 rounded-xl bg-primary text-primary-foreground transition-[transform,background-color] duration-150 hover:bg-primary/90 active:scale-90',
                        className,
                    )}
                >
                    <Mic />
                </Button>
            </TooltipTrigger>
            <TooltipContent>{t('Record voice note')}</TooltipContent>
        </Tooltip>
    );
}

/** What the reply box shows while recording: cancel, the time so far, send. */
export function RecordingBar({
    voice,
    className,
}: {
    voice: VoiceRecorder;
    className?: string;
}) {
    const { cancel, send } = voice;

    // Esc throws the recording away; Enter sends it.
    useEffect(() => {
        const key = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                cancel();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                send();
            }
        };
        window.addEventListener('keydown', key);

        return () => window.removeEventListener('keydown', key);
    }, [cancel, send]);

    const m = Math.floor(voice.seconds / 60);
    const s = String(voice.seconds % 60).padStart(2, '0');

    return (
        <div
            className={cn(
                'flex items-center gap-1.5 rounded-2xl border border-destructive/30 bg-destructive/[0.04] p-1.5',
                className,
            )}
        >
            <Tooltip>
                <TooltipTrigger asChild>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={voice.cancel}
                        aria-label={t('Delete recording')}
                        className="shrink-0 rounded-xl text-muted-foreground hover:text-destructive"
                    >
                        <Trash2 />
                    </Button>
                </TooltipTrigger>
                <TooltipContent>{t('Delete (Esc)')}</TooltipContent>
            </Tooltip>
            <span
                role="status"
                className="flex min-w-0 flex-1 items-center gap-2 px-1 text-sm"
            >
                <span
                    aria-hidden
                    className="size-2.5 shrink-0 animate-pulse rounded-full bg-destructive motion-reduce:animate-none"
                />
                <span className="font-medium tabular-nums">
                    {m}:{s}
                </span>
                <span className="truncate text-muted-foreground">
                    {t('Recording voice note')}
                </span>
            </span>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Button
                        type="button"
                        size="icon"
                        onClick={voice.send}
                        aria-label={t('Send voice note')}
                        className="shrink-0 rounded-xl bg-primary text-primary-foreground transition-[transform,background-color] duration-150 hover:bg-primary/90 active:scale-90"
                    >
                        <SendHorizontal />
                    </Button>
                </TooltipTrigger>
                <TooltipContent>{t('Send (Enter)')}</TooltipContent>
            </Tooltip>
        </div>
    );
}
