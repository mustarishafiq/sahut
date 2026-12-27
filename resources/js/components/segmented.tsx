import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

type Option<K extends string> = {
    key: K;
    label: string;
    count?: number;
    /** Someone is waiting on you: the count is lit green. */
    alert?: boolean;
};

/** Views of a list, one at a time: the picked one lies on the track and slides to the next. */
export function Segmented<K extends string>({
    id,
    label,
    value,
    options,
    onChange,
    large,
    className,
}: {
    id: string;
    label: string;
    value: K;
    options: Option<K>[];
    onChange: (key: K) => void;
    /** For a few words that matter: taller, larger text. */
    large?: boolean;
    className?: string;
}) {
    return (
        <div
            role="tablist"
            aria-label={label}
            className={cn('segment overflow-x-auto', className)}
        >
            {options.map((o) => {
                const on = o.key === value;

                return (
                    <button
                        key={o.key}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => onChange(o.key)}
                        className={cn(
                            'relative isolate flex h-9 flex-auto items-center justify-center gap-1 rounded-lg px-1 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset lg:h-8 lg:px-1.5',
                            large &&
                                'h-10 text-sm min-[22.5rem]:text-[0.9375rem] lg:h-9 lg:text-sm',
                            on && 'text-foreground',
                        )}
                    >
                        {on && (
                            <motion.span
                                layoutId={id}
                                transition={{
                                    type: 'spring',
                                    stiffness: 520,
                                    damping: 38,
                                }}
                                className="absolute inset-0 -z-10 rounded-lg bg-card shadow-[0_1px_2px_rgb(20_30_28/0.14)] dark:bg-foreground/10"
                            />
                        )}
                        {o.label}
                        {o.count !== undefined && o.count > 0 && (
                            <span
                                className={cn(
                                    'text-xs tabular-nums',
                                    o.alert
                                        ? 'font-semibold text-primary'
                                        : 'font-normal text-muted-foreground',
                                )}
                            >
                                {o.count}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
