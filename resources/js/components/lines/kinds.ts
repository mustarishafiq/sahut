import { BadgeCheck, Mail, QrCode } from 'lucide-react';

/** The kinds of line there are, as people choose and see them. */
export const kinds = [
    {
        key: 'whatsapp',
        icon: QrCode,
        title: 'WhatsApp by QR code',
        text: 'Any number, linked like WhatsApp Web',
    },
    {
        key: 'whatsapp_cloud',
        icon: BadgeCheck,
        title: 'Official WhatsApp',
        text: "A business number on Meta's Cloud API",
    },
    {
        key: 'email',
        icon: Mail,
        title: 'Email',
        text: 'Gmail, mail hosting or Microsoft 365',
    },
] as const;
