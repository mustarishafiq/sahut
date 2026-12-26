import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** Searches as you type, a moment after the last key. */
export function SearchBox({
    value,
    label,
    placeholder,
    className,
    onChange,
}: {
    value: string;
    label: string;
    placeholder: string;
    className?: string;
    onChange: (q: string) => void;
}) {
    const [text, setText] = useState(value);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);

    return (
        <div className={cn('relative', className)}>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
                type="search"
                value={text}
                aria-label={label}
                placeholder={placeholder}
                onChange={(e) => {
                    const q = e.target.value;
                    setText(q);
                    clearTimeout(timer.current);
                    timer.current = setTimeout(() => onChange(q.trim()), 300);
                }}
                className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/15 focus-visible:outline-none max-md:text-base [&::-webkit-search-cancel-button]:hidden"
            />
        </div>
    );
}
