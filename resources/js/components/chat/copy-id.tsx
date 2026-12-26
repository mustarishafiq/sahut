import { Check, Copy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** An id people paste into automations (n8n), shown in monospace and copied with one click. */
export function CopyId({
    label,
    value,
    className,
    bare = false,
}: {
    label: string;
    value: string | number;
    className?: string;
    /** Show only the value; the label is still read out. */
    bare?: boolean;
}) {
    const [done, setDone] = useState(false);
    const text = String(value);

    return (
        <button
            type="button"
            onClick={() => {
                void navigator.clipboard.writeText(text).then(() => {
                    setDone(true);
                    setTimeout(() => setDone(false), 1400);
                });
            }}
            aria-label={t('Copy :label: :text', { label, text })}
            className={cn(
                'group/copy inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                className,
            )}
        >
            {!bare && <span className="shrink-0">{label}</span>}
            <span className="truncate text-foreground/80 tabular-nums">
                {text}
            </span>
            <AnimatePresence mode="wait" initial={false}>
                <motion.span
                    key={done ? 'done' : 'copy'}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="shrink-0"
                >
                    {done ? (
                        <Check className="size-3.5 text-ok" />
                    ) : (
                        <Copy className="size-3.5 opacity-50 group-hover/copy:opacity-100" />
                    )}
                </motion.span>
            </AnimatePresence>
        </button>
    );
}
