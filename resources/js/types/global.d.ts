import type { Auth } from '@/types/auth';

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            /** The public demo: a made-up shop, nothing is sent. */
            demo: boolean;
            locale: import('@/lib/i18n').Locale;
            /** Each language's key and its own name. */
            locales: Record<string, string>;
            auth: Auth;
            /** The team's pictures, by person's id. */
            staffPhotos: Record<number, string>;
            sidebarOpen: boolean;
            unreadTotal: number;
            linesDown: import('@/types/chat').Device[];
            menuLines: (Pick<
                import('@/types/chat').Device,
                'id' | 'name' | 'color'
            > & { open_count: number })[];
            [key: string]: unknown;
        };
    }
}
