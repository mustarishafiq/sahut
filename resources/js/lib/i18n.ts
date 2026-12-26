import ms from '../../../lang/ms.json';

/**
 * Words in the reader's language. English is the key; lang/ms.json holds the Malay, the same file
 * the server's __() reads. The language stands on <html lang> and never changes without a full
 * load of the page, so t() may also be used outside components.
 */
export type Locale = 'ms' | 'en';

export const locale: Locale =
    typeof document !== 'undefined' && document.documentElement.lang === 'ms'
        ? 'ms'
        : 'en';

const words: Record<string, string> = locale === 'ms' ? ms : {};

type Vars = Record<string, string | number | null | undefined>;

/** t('Assigned to :name', { name }) */
export function t(text: string, vars?: Vars): string {
    const found = words[text] ?? text;

    return vars
        ? found.replace(/:([a-z]+)/gi, (whole, key: string) =>
              key in vars ? String(vars[key] ?? '') : whole,
          )
        : found;
}

/** tn(3, ':count line', ':count lines'): Malay uses one form for both. */
export function tn(
    count: number,
    one: string,
    many: string,
    vars?: Vars,
): string {
    return t(count === 1 ? one : many, { count, ...vars });
}

/** For dates and times. */
export const dateLocale = locale === 'ms' ? 'ms-MY' : 'en-GB';
