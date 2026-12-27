import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import type { Passkey } from '@/types/auth';
import { t } from '@/lib/i18n';

type Props = {
    passkey: Passkey;
    onDelete: (id: number, onError: () => void) => void;
};

export default function PasskeyItem({ passkey, onDelete }: Props) {
    const [isDeleting, setIsDeleting] = useState(false);

    const handleDelete = () => {
        setIsDeleting(true);
        onDelete(passkey.id, () => setIsDeleting(false));
    };

    return (
        <li className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
                <p className="truncate text-base leading-snug font-medium">
                    {passkey.name}
                </p>
                <p className="text-sm text-muted-foreground">
                    {passkey.last_used_at_diff
                        ? t('Last used :lastusedatdiff', {
                              lastusedatdiff: passkey.last_used_at_diff,
                          })
                        : t('Added :createdatdiff', {
                              createdatdiff: passkey.created_at_diff,
                          })}
                </p>
            </div>

            <Dialog>
                <DialogTrigger asChild>
                    <Button
                        variant="ghost"
                        className="h-10 px-2.5 text-muted-foreground hover:text-destructive"
                    >
                        {t('Remove')}
                    </Button>
                </DialogTrigger>
                <DialogContent className="lg:max-w-md">
                    <DialogTitle>{t('Remove passkey')}</DialogTitle>
                    <DialogDescription>
                        {t(
                            'Remove passkey ":name"? You will no longer be able to log in with it.',
                            { name: passkey.name },
                        )}
                    </DialogDescription>
                    <DialogFooter className="gap-2">
                        <DialogClose asChild>
                            <Button variant="secondary">{t('Cancel')}</Button>
                        </DialogClose>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                            disabled={isDeleting}
                        >
                            {isDeleting ? t('Removing…') : t('Remove passkey')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </li>
    );
}
