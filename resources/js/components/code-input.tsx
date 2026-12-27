import { OTPInput, REGEXP_ONLY_DIGITS } from 'input-otp';
import type { SlotProps } from 'input-otp';
import { cn } from '@/lib/utils';

const LENGTH = 6;

/** The six digits from an authenticator app, three and three as the app shows them. Sends the form when the last one is in. */
export function CodeInput({
    value,
    onChange,
    label,
    wrong,
}: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    /** The last code was refused. */
    wrong?: boolean;
}) {
    return (
        <OTPInput
            name="code"
            aria-label={label}
            aria-invalid={wrong}
            maxLength={LENGTH}
            value={value}
            onChange={onChange}
            // Codes are often copied with a space in the middle.
            pasteTransformer={(text) => text.replace(/\D/g, '')}
            pattern={REGEXP_ONLY_DIGITS}
            autoFocus
            onComplete={() =>
                document
                    .querySelector<HTMLInputElement>('input[name=code]')
                    ?.form?.requestSubmit()
            }
            containerClassName="w-full"
            render={({ slots }) => (
                <div className="flex w-full gap-3 sm:gap-4">
                    {[slots.slice(0, 3), slots.slice(3)].map((half, i) => (
                        <div key={i} className="grid flex-1 grid-cols-3 gap-2">
                            {half.map((slot, n) => (
                                <Digit key={n} {...slot} wrong={wrong} />
                            ))}
                        </div>
                    ))}
                </div>
            )}
        />
    );
}

function Digit({
    char,
    isActive,
    hasFakeCaret,
    wrong,
}: SlotProps & { wrong?: boolean }) {
    return (
        <div
            className={cn(
                'grid h-14 place-items-center rounded-xl border border-input bg-card text-2xl font-semibold tabular-nums transition-[border-color,box-shadow] duration-150 sm:h-15',
                char && 'border-foreground/30',
                wrong && 'border-destructive',
                isActive && 'border-primary ring-3 ring-ring/30',
            )}
        >
            {char}
            {hasFakeCaret && (
                <span className="h-6 w-0.5 animate-caret-blink rounded-full bg-primary duration-1000" />
            )}
        </div>
    );
}
