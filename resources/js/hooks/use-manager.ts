import { usePage } from '@inertiajs/react';

/** Whether this person is an owner or admin. The server checks too; this only decides what to show. */
export function useManager(): boolean {
    return usePage().props.auth.manager;
}
