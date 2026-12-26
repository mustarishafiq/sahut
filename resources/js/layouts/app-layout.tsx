import AppRailLayout from '@/layouts/app/app-rail-layout';
import type { BreadcrumbItem } from '@/types';

export default function AppLayout({
    children,
}: {
    breadcrumbs?: BreadcrumbItem[];
    children: React.ReactNode;
}) {
    return <AppRailLayout>{children}</AppRailLayout>;
}
