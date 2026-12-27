import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Check, ChevronRight, Mail, UserMinus, UserPlus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { StaffAvatar } from '@/components/avatar';
import { Banner } from '@/components/customers/photo';
import InputError from '@/components/input-error';
import { panelDanger } from '@/components/panel';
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
import { Label } from '@/components/ui/label';
import { dateLocale, t, tn } from '@/lib/i18n';
import { roleName } from '@/lib/roles';
import { cn } from '@/lib/utils';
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

const roleHint: Record<Role, string> = {
    owner: t('Everything, and who may do what.'),
    admin: t('Lines and shared settings; can invite and remove agents.'),
    agent: t('Chats, tickets and reports.'),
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
    const [inviting, setInviting] = useState(false);
    const [openId, setOpenId] = useState<number | null>(null);
    const [removing, setRemoving] = useState<Member | null>(null);
    const opened = members.find((m) => m.id === openId) ?? null;

    return (
        <>
            <Head title={t('Team')} />

            <Button
                className="absolute top-0 right-0"
                onClick={() => setInviting(true)}
            >
                <UserPlus />
                {t('Invite')}
            </Button>

            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
                <AnimatePresence initial={false}>
                    {members.map((m) => (
                        <motion.li
                            key={m.id}
                            layout
                            exit={{ opacity: 0, height: 0 }}
                            className={cn(
                                'relative flex items-center gap-3 overflow-hidden px-4 py-3.5 sm:px-5',
                                m.editable &&
                                    'transition-colors hover:bg-foreground/[0.025]',
                            )}
                        >
                            <StaffAvatar
                                person={m}
                                className="size-12 text-[0.9375rem]"
                            />
                            <div className="min-w-0 flex-1">
                                <p className="text-base leading-snug font-medium break-words">
                                    {m.editable ? (
                                        <button
                                            type="button"
                                            onClick={() => setOpenId(m.id)}
                                            className="text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                                        >
                                            {m.name}
                                        </button>
                                    ) : (
                                        m.name
                                    )}
                                    {m.me && (
                                        <span className="font-normal text-muted-foreground">
                                            {' '}
                                            {t('(you)')}
                                        </span>
                                    )}
                                </p>
                                <p className="truncate text-sm text-muted-foreground">
                                    {m.email}
                                </p>
                            </div>
                            <span className="shrink-0 text-sm text-muted-foreground">
                                {roleName[m.role]}
                            </span>
                            {m.editable && (
                                <ChevronRight
                                    aria-hidden
                                    className="-ml-1 size-4 shrink-0 text-muted-foreground"
                                />
                            )}
                        </motion.li>
                    ))}
                </AnimatePresence>
            </ul>

            {invitations.length > 0 && (
                <section>
                    <h2 className="font-semibold">{t('Invited')}</h2>
                    <ul className="mt-3 divide-y overflow-hidden rounded-2xl border bg-card">
                        {invitations.map((i) => (
                            <li
                                key={i.id}
                                className="flex items-center gap-3 px-4 py-3.5 sm:px-5"
                            >
                                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-foreground/[0.05] text-muted-foreground">
                                    <Mail className="size-5" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-base leading-snug font-medium">
                                        {i.email}
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                        {i.expired
                                            ? t(
                                                  'Link expired; invite again for a new one',
                                              )
                                            : t(
                                                  ':role, link works until :date',
                                                  {
                                                      role: roleName[i.role],
                                                      date: new Date(
                                                          i.expires_at,
                                                      ).toLocaleDateString(
                                                          dateLocale,
                                                          {
                                                              day: 'numeric',
                                                              month: 'short',
                                                          },
                                                      ),
                                                  },
                                              )}
                                    </p>
                                </div>
                                {i.editable && (
                                    <Button
                                        variant="ghost"
                                        className="h-10 px-2.5 text-muted-foreground hover:text-destructive"
                                        aria-label={t(
                                            'Cancel the invitation for :email',
                                            { email: i.email },
                                        )}
                                        onClick={() =>
                                            router.delete(
                                                `/settings/team/invitations/${i.id}`,
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        {t('Cancel')}
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <SecretDialog secret={secret} onClose={clearSecret} />

            <Dialog open={inviting} onOpenChange={setInviting}>
                <DialogContent className="lg:max-w-md">
                    <InviteForm
                        roles={roles}
                        days={days}
                        onDone={() => setInviting(false)}
                    />
                </DialogContent>
            </Dialog>

            <Dialog
                open={opened !== null}
                onOpenChange={(o) => !o && setOpenId(null)}
            >
                <DialogContent className="gap-0 overflow-x-hidden p-0 lg:max-w-md">
                    {opened && (
                        <MemberDetails
                            member={opened}
                            roles={roles}
                            onRemove={() => {
                                setOpenId(null);
                                setRemoving(opened);
                            }}
                        />
                    )}
                </DialogContent>
            </Dialog>

            <Dialog
                open={removing !== null}
                onOpenChange={(o) => !o && setRemoving(null)}
            >
                <DialogContent className="lg:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {t('Remove :name?', { name: removing?.name })}
                        </DialogTitle>
                        <DialogDescription>
                            {t(
                                'They are signed out at once and their API tokens stop working.',
                            )}
                            {removing?.open_chats
                                ? ` ${tn(removing.open_chats, 'Their :count open chat goes back to nobody.', 'Their :count open chats go back to nobody.')}`
                                : ''}{' '}
                            {t(
                                "Messages they sent stay. This can't be undone.",
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setRemoving(null)}
                        >
                            {t('Cancel')}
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
                            {t('Remove from team')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

/** Someone else's account: what they may do, and taking them off the team. */
function MemberDetails({
    member,
    roles,
    onRemove,
}: {
    member: Member;
    roles: Role[];
    onRemove: () => void;
}) {
    const { staffPhotos } = usePage().props;

    return (
        <>
            <Banner
                name={member.name}
                photo={staffPhotos[member.id]}
                className="h-24"
            />
            <div className="px-6 pb-6">
                <StaffAvatar
                    person={member}
                    className="relative -mt-10 size-20 text-2xl ring-4 ring-card"
                />
                <DialogTitle className="mt-3 text-xl leading-snug">
                    {member.name}
                </DialogTitle>
                <DialogDescription className="text-[0.9375rem] break-words">
                    {member.email}
                </DialogDescription>
                {member.open_chats > 0 && (
                    <p className="mt-1 text-[0.9375rem]">
                        {tn(
                            member.open_chats,
                            ':count open chat',
                            ':count open chats',
                        )}
                    </p>
                )}
                <div className="mt-5">
                    <RoleChoices
                        value={member.role}
                        roles={roles}
                        onPick={(role) =>
                            router.patch(
                                `/settings/team/${member.id}`,
                                { role },
                                { preserveScroll: true, preserveState: true },
                            )
                        }
                    />
                </div>
                <button
                    type="button"
                    className={cn(panelDanger, '-mx-3 mt-4 w-auto')}
                    onClick={onRemove}
                >
                    <UserMinus />
                    {t('Remove from team')}
                </button>
            </div>
        </>
    );
}

function InviteForm({
    roles,
    days,
    onDone,
}: {
    roles: Role[];
    days: number;
    onDone: () => void;
}) {
    const form = useForm<{ email: string; role: Role }>({
        email: '',
        role: 'agent',
    });

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                form.post('/settings/team/invitations', {
                    preserveScroll: true,
                    onSuccess: onDone,
                });
            }}
            className="grid gap-5"
        >
            <div className="pr-8">
                <DialogTitle>{t('Invite someone')}</DialogTitle>
                <DialogDescription className="mt-1.5">
                    {t(
                        'You get a link to send them yourself. It works once, for :count days.',
                        { count: days },
                    )}
                </DialogDescription>
            </div>
            <div className="grid gap-2">
                <Label htmlFor="invite-email">{t('Email address')}</Label>
                <Input
                    id="invite-email"
                    type="email"
                    required
                    value={form.data.email}
                    onChange={(e) => form.setData('email', e.target.value)}
                    placeholder="name@example.com"
                    className="h-12 lg:h-10"
                />
                <InputError message={form.errors.email} />
            </div>
            <div>
                <RoleChoices
                    value={form.data.role}
                    roles={roles}
                    onPick={(role) => form.setData('role', role)}
                />
                <InputError message={form.errors.role} />
            </div>
            <Button
                type="submit"
                className="h-12 lg:h-10"
                disabled={form.processing}
            >
                {t('Make invite link')}
            </Button>
        </form>
    );
}

/** What someone may do: every role with what it means. */
function RoleChoices({
    value,
    roles,
    onPick,
}: {
    value: Role;
    roles: Role[];
    onPick: (role: Role) => void;
}) {
    return (
        <div role="radiogroup" aria-label={t('Role')} className="grid gap-2">
            {roles.map((role) => {
                const on = role === value;

                return (
                    <button
                        key={role}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => !on && onPick(role)}
                        className={cn(
                            'flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                            on
                                ? 'border-primary bg-primary/[0.06]'
                                : 'hover:bg-foreground/[0.025]',
                        )}
                    >
                        <span className="min-w-0 flex-1">
                            <span className="block font-medium">
                                {roleName[role]}
                            </span>
                            <span className="block text-sm text-muted-foreground">
                                {roleHint[role]}
                            </span>
                        </span>
                        {on && <Check className="size-5 text-primary" />}
                    </button>
                );
            })}
        </div>
    );
}
