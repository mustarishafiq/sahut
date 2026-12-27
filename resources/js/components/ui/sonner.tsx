import { useFlashToast } from '@/hooks/use-flash-toast';
import { useAppearance } from '@/hooks/use-appearance';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

function Toaster({ ...props }: ToasterProps) {
    const { appearance } = useAppearance();

    const below =
        typeof window !== 'undefined' &&
        window.matchMedia('(max-width: 1023px)').matches;

    useFlashToast();

    return (
        <Sonner
            theme={appearance}
            className="toaster group"
            // Below lg the bottom holds the menu and every panel's main button.
            position={below ? 'top-center' : 'bottom-right'}
            style={
                {
                    '--normal-bg': 'var(--glass-tint-strong)',
                    '--normal-text': 'var(--popover-foreground)',
                    '--normal-border': 'var(--glass-edge)',
                    '--border-radius': '0.875rem',
                } as React.CSSProperties
            }
            toastOptions={{
                classNames: {
                    toast: 'font-sans !shadow-[inset_0_1px_0_0_var(--glass-highlight),var(--glass-shadow)] backdrop-blur-[24px] backdrop-saturate-[1.8]',
                    description: '!text-muted-foreground',
                },
            }}
            {...props}
        />
    );
}

export { Toaster };
