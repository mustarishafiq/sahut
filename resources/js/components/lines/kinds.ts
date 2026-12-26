import { BadgeCheck, Mail, QrCode } from 'lucide-react';
import { t } from '@/lib/i18n';

/** The kinds of line there are, as people choose and see them. */
export const kinds = [
    {
        key: 'whatsapp',
        icon: QrCode,
        title: t('WhatsApp by QR code'),
        text: t('Any number, linked like WhatsApp Web'),
    },
    {
        key: 'whatsapp_cloud',
        icon: BadgeCheck,
        title: t('Official WhatsApp'),
        text: t("A business number on Meta's Cloud API"),
    },
    {
        key: 'email',
        icon: Mail,
        title: t('Email'),
        text: t('Gmail, mail hosting or Microsoft 365'),
    },
] as const;
