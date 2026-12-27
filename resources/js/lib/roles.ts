import { t } from '@/lib/i18n';
import type { Role } from '@/types/auth';

export const roleName: Record<Role, string> = {
    owner: t('Owner'),
    admin: t('Admin'),
    agent: t('Agent'),
};
