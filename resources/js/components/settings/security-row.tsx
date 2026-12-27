import { ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

/** One way to sign in: how it stands now, and a panel to change it. */
export function SecurityRow({
    icon: Icon,
    title,
    now,
    good,
    heading,
    hint,
    open,
    onOpenChange,
    children,
}: {
    icon: LucideIcon;
    title: string;
    now: string;
    /** In use, and safer for it. */
    good?: boolean;
    /** The panel's title when it is not the row's. */
    heading?: string;
    hint: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: React.ReactNode;
}) {
    return (
        <li>
            <button
                type="button"
                onClick={() => onOpenChange(true)}
                className="flex w-full items-center gap-4 px-4 py-4 text-left transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5"
            >
                <span
                    className={cn(
                        'grid size-12 shrink-0 place-items-center rounded-full',
                        good
                            ? 'bg-primary/10 text-primary'
                            : 'bg-foreground/[0.05] text-muted-foreground',
                    )}
                >
                    <Icon className="size-5.5" strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-base leading-snug font-medium">
                        {title}
                    </span>
                    <span className="block text-[0.9375rem] text-muted-foreground">
                        {now}
                    </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="lg:max-w-md">
                    <div className="pr-8">
                        <DialogTitle>{heading ?? title}</DialogTitle>
                        <DialogDescription className="mt-1.5 text-[0.9375rem]">
                            {hint}
                        </DialogDescription>
                    </div>
                    {children}
                </DialogContent>
            </Dialog>
        </li>
    );
}
