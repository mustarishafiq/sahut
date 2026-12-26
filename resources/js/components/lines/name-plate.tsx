import { Check } from 'lucide-react';
import InputError from '@/components/input-error';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { LineColor } from '@/types/chat';
import { t } from '@/lib/i18n';

/** The top of a line's dialog, like the top of its card: its name, typed straight onto its own colour. */
export function NamePlate({
    title,
    description,
    name,
    color,
    colors,
    colorNames,
    error,
    onName,
    onColor,
}: {
    title: string;
    /** For screen readers. */
    description: string;
    name: string;
    color: LineColor;
    colors: LineColor[];
    colorNames: Record<LineColor, string>;
    error: string | undefined;
    onName: (name: string) => void;
    onColor: (color: LineColor) => void;
}) {
    return (
        <div
            data-line={color}
            className="shrink-0 border-b px-6 pt-5 pb-4 transition-colors"
        >
            <DialogTitle className="text-sm font-medium text-muted-foreground">
                {title}
            </DialogTitle>
            <DialogDescription className="sr-only">
                {description}
            </DialogDescription>
            <label htmlFor="line-name" className="sr-only">
                {t('Name')}
            </label>
            <input
                id="line-name"
                autoFocus
                autoComplete="off"
                maxLength={60}
                value={name}
                onChange={(e) => onName(e.target.value)}
                placeholder={t('Name this line')}
                aria-invalid={error !== undefined}
                aria-describedby="line-name-error"
                className="mt-2 w-full border-b-2 border-foreground/15 bg-transparent pb-1.5 text-2xl font-semibold transition-colors outline-none placeholder:text-muted-foreground/70 focus:border-(--line) aria-invalid:border-destructive"
            />
            <div id="line-name-error">
                <InputError message={error} className="mt-1.5" />
            </div>
            <fieldset className="mt-3 -ml-1.5 flex flex-wrap">
                <legend className="sr-only">{t('Colour')}</legend>
                {colors.map((c) => (
                    <label
                        key={c}
                        data-line={c}
                        title={colorNames[c]}
                        className="group grid size-9 cursor-pointer place-items-center"
                    >
                        <input
                            type="radio"
                            name="line-color"
                            checked={color === c}
                            onChange={() => onColor(c)}
                            className="sr-only"
                        />
                        <span className="grid size-6 place-items-center rounded-full bg-(--line) ring-offset-2 ring-offset-card group-has-checked:ring-2 group-has-checked:ring-(--line) group-has-focus-visible:ring-2 group-has-focus-visible:ring-ring">
                            {color === c && (
                                <Check className="size-3.5 text-white" />
                            )}
                        </span>
                        <span className="sr-only">{colorNames[c]}</span>
                    </label>
                ))}
            </fieldset>
        </div>
    );
}
