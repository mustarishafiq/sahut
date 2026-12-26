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
            auth: Auth;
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
