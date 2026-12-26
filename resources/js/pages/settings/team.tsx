import { Head, router, useForm } from '@inertiajs/react';
import { Trash2, UserPlus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { SecretDialog, useFlashSecret } from '@/components/secret';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { hue, initials } from '@/lib/chat';
import type { Role } from '@/types/auth';

type Member = {
    id: number;
    name: string;
    email: string;
    role: Role;
    open_chats: number;
    me: boolean;
    editable: boolean;
};

type Invitation = {
    id: number;
    email: string;
    role: Role;
    expires_at: string;
    expired: boolean;
    editable: boolean;
};

const roleName: Record<Role, string> = {
    owner: 'Owner',
    admin: 'Admin',
    agent: 'Agent',
};

const roleHint: Record<Role, string> = {
    owner: 'Everything, and who may do what.',
    admin: 'Lines and shared settings; can invite and remove agents.',
    agent: 'Chats, tickets and reports.',
};

/** Who has an account and what they may do. */
export default function Team({
    members,
    invitations,
    roles,
    days,
}: {
    members: Member[];
    invitations: Invitation[];
    roles: Role[];
    days: number;
}) {
    const [secret, clearSecret] = useFlashSecret();
    const [removing, setRemoving] = useState<Member | null>(null);
    const form = useForm<{ email: string; role: Role }>({
        email: '',
        role: 'agent',
    });

    return (
        <>
            <Head title="Team" />
            <h1 className="sr-only">Team</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Team"
                    description="Nobody can sign up by themselves. Make an invite link for each person and send it to them."
                />

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/settings/team/invitations', {
                            preserveScroll: true,
                            onSuccess: () => form.reset(),
                        });
                    }}
                    className="rounded-2xl border bg-card p-4"
                >
                    <div className="flex flex-col gap-2 sm:flex-row md:flex-col lg:flex-row">
                        <Input
                            type="email"
                            required
                            value={form.data.email}
                            onChange={(e) =>
                                form.setData('email', e.target.value)
                            }
                            placeholder="name@example.com"
                            aria-label="Email address"
                            className="sm:flex-1 md:flex-none lg:flex-1"
                        />
                        <RoleSelect
                            value={form.data.role}
                            roles={roles}
                            label="Role"
                            className="w-full sm:w-28 md:w-full lg:w-28"
                            onChange={(role) => form.setData('role', role)}
                        />
                        <Button type="submit" disabled={form.processing}>
                            <UserPlus /> Make invite link
                        </Button>
                    </div>
                    <InputError message={form.errors.email} className="mt-2" />
                    <InputError message={form.errors.role} className="mt-2" />
                    <p className="mt-3 text-xs text-muted-foreground">
                        {roleName[form.data.role]}: {roleHint[form.data.role]}{' '}
                        The link works once, for {days} days.
                    </p>
                </form>

                {invitations.length > 0 && (
                    <section>
                        <h2 className="text-sm font-medium">Invited</h2>
                        <ul className="mt-2 divide-y rounded-2xl border border-dashed">
                            {invitations.map((i) => (
                                <li
                                    key={i.id}
                                    className="flex items-center gap-3 px-4 py-3"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm">
                                            {i.email}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {roleName[i.role]} ·{' '}
                                            {i.expired
                                                ? 'Link expired; invite again for a new one'
                                                : `Until ${new Date(i.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}
                                        </p>
                                    </div>
                                    {i.editable && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="size-9 text-muted-foreground"
                                            aria-label={`Cancel the invitation for ${i.email}`}
                                            onClick={() =>
                                                router.delete(
                                                    `/settings/team/invitations/${i.id}`,
                                                    { preserveScroll: true },
                                                )
                                            }
                                        >
                                            <X />
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                <ul className="divide-y rounded-2xl border bg-card">
                    <AnimatePresence initial={false}>
                        {members.map((m) => (
                            <motion.li
                                key={m.id}
                                layout
                                exit={{ opacity: 0, height: 0 }}
                                className="flex flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden px-4 py-3"
                            >
                                <span
                                    data-who
                                    style={
                                        {
                                            '--who': hue(m.name),
                                        } as React.CSSProperties
                                    }
                                    className="grid size-9 shrink-0 place-items-center rounded-full bg-(--who-soft) text-xs font-semibold text-(--who-ink)"
                                    aria-hidden
                                >
                                    {initials(m.name)}
                                </span>
                                <div className="min-w-0 flex-1 basis-32">
                                    <p className="truncate text-sm font-medium">
                                        {m.name}
                                        {m.me && (
                                            <span className="font-normal text-muted-foreground">
                                                {' '}
                                                (you)
                                            </span>
                                        )}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        {m.email}
                                    </p>
                                </div>
                                {m.editable ? (
                                    <div className="flex items-center gap-1">
                                        <RoleSelect
                                            value={m.role}
                                            roles={roles}
                                            label={`Role of ${m.name}`}
                                            onChange={(role) =>
                                                router.patch(
                                                    `/settings/team/${m.id}`,
                                                    { role },
                                                    { preserveScroll: true },
                                                )
                                            }
                                        />
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="size-9 text-muted-foreground hover:text-destructive"
                                            aria-label={`Remove ${m.name}`}
                                            onClick={() => setRemoving(m)}
                                        >
                                            <Trash2 />
                                        </Button>
                                    </div>
                                ) : (
                                    <span className="text-sm text-muted-foreground">
                                        {roleName[m.role]}
                                    </span>
                                )}
                            </motion.li>
                        ))}
                    </AnimatePresence>
                </ul>
            </div>

            <SecretDialog secret={secret} onClose={clearSecret} />

            <Dialog
                open={removing !== null}
                onOpenChange={(o) => !o && setRemoving(null)}
            >
                <DialogContent className="lg:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Remove {removing?.name}?</DialogTitle>
                        <DialogDescription>
                            They are signed out at once and their API tokens
                            stop working.
                            {removing?.open_chats
                                ? ` Their ${removing.open_chats} open ${removing.open_chats === 1 ? 'chat goes' : 'chats go'} back to nobody.`
                                : ''}{' '}
                            Messages they sent stay. This can't be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setRemoving(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() =>
                                removing &&
                                router.delete(`/settings/team/${removing.id}`, {
                                    preserveScroll: true,
                                    onFinish: () => setRemoving(null),
                                })
                            }
                        >
                            Remove from team
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function RoleSelect({
    value,
    roles,
    label,
    onChange,
    className = 'w-28',
}: {
    value: Role;
    roles: Role[];
    label: string;
    onChange: (role: Role) => void;
    className?: string;
}) {
    return (
        <Select value={value} onValueChange={(v) => onChange(v as Role)}>
            <SelectTrigger className={className} aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {roles.map((r) => (
                    <SelectItem key={r} value={r}>
                        {roleName[r]}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

Team.layout = {
    breadcrumbs: [{ title: 'Team', href: '/settings/team' }],
};
