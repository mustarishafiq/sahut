import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Check,
    CheckCircle2,
    ChevronRight,
    FlaskConical,
    Pencil,
    Plus,
    Trash2,
    X,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { LineDot } from '@/components/chat/line';
import { PRIORITY } from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import InputError from '@/components/input-error';
import { Fact, panelAction, panelDanger } from '@/components/panel';
import { Segmented } from '@/components/segmented';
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
import { Switch, SwitchRow } from '@/components/ui/switch';
import { api, formatPhone, listTime } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type {
    Device,
    TicketBlock,
    TicketPriority,
    TicketRule,
} from '@/types/chat';
import { t, tn } from '@/lib/i18n';

type Props = {
    rules: TicketRule[];
    devices: Device[];
    types: TicketTypes;
    priorities: TicketPriority[];
    defaultKeywords: string[];
    blocks: TicketBlock[];
};

type TestResult = {
    matched: boolean;
    reason: string;
    keyword: string | null;
    type: string | null;
    priority: TicketPriority;
    subject: string | null;
};

type RuleTab = 'triggers' | 'keywords' | 'classification';

const keep = { preserveScroll: true, preserveState: true } as const;

function parseList(raw: string, stripAt = false): string[] {
    return Array.from(
        new Set(
            raw
                .split(/[\n,]+/)
                .map((s) => s.trim().toLowerCase())
                .map((s) => (stripAt ? s.replace(/^@+/, '') : s))
                .map((s) => s.replace(/\s+/g, ' ').trim())
                .filter(Boolean),
        ),
    );
}

/** What a rule works with, in a few words. */
function summary(rule: TicketRule): string {
    return [
        rule.device_ids.length > 0
            ? tn(rule.device_ids.length, ':count line', ':count lines')
            : t('No line uses it yet'),
        tn(rule.keywords.length, ':count keyword', ':count keywords'),
    ].join(', ');
}

/** The rules that open tickets by themselves, one row each; everything else is in the rule. */
export default function AutoTickets({
    rules,
    devices,
    types,
    priorities,
    defaultKeywords,
    blocks,
}: Props) {
    const [editing, setEditing] = useState<TicketRule | 'new' | null>(null);
    const [testing, setTesting] = useState<TicketRule | null>(null);
    const [removing, setRemoving] = useState<TicketRule | null>(null);
    const [openId, setOpenId] = useState<number | null>(null);
    const opened = rules.find((r) => r.id === openId) ?? null;

    /** Close the rule and go on in the next panel. */
    const next = (go: (rule: TicketRule) => void) => () => {
        setOpenId(null);

        if (opened) {
            go(opened);
        }
    };

    return (
        <>
            <Head title={t('Auto-tickets')} />

            <p className="max-w-prose text-[0.9375rem] text-muted-foreground">
                {t(
                    'A message with one of your keywords opens a ticket by itself. The customer sees nothing.',
                )}
            </p>

            {rules.length === 0 ? (
                <div className="rounded-2xl border bg-card px-6 py-12 text-center">
                    <p className="font-medium">
                        {t('No auto-ticket rules yet')}
                    </p>
                    <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                        {t('The first one comes with keywords ready to use.')}
                    </p>
                    <Button
                        className="mt-5 h-12 lg:h-10"
                        onClick={() => setEditing('new')}
                    >
                        <Plus />
                        {t('New rule')}
                    </Button>
                </div>
            ) : (
                <div className="divide-y overflow-hidden rounded-2xl border bg-card">
                    <ul className="divide-y">
                        {rules.map((rule) => (
                            <li
                                key={rule.id}
                                className="relative flex min-h-20 items-center gap-4 px-4 py-3.5 transition-colors hover:bg-foreground/[0.025] sm:px-5"
                            >
                                <div className="min-w-0 flex-1">
                                    <button
                                        type="button"
                                        onClick={() => setOpenId(rule.id)}
                                        className="block w-full truncate text-left text-base leading-snug font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                                    >
                                        {rule.name}
                                    </button>
                                    <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
                                        {summary(rule)}
                                    </p>
                                </div>
                                <span className="relative z-10">
                                    <Switch
                                        on={rule.enabled}
                                        label={
                                            rule.enabled
                                                ? t('Turn off :name', {
                                                      name: rule.name,
                                                  })
                                                : t('Turn on :name', {
                                                      name: rule.name,
                                                  })
                                        }
                                        onFlip={() =>
                                            router.patch(
                                                `/settings/auto-tickets/${rule.id}`,
                                                {
                                                    ...rule,
                                                    enabled: !rule.enabled,
                                                },
                                                keep,
                                            )
                                        }
                                    />
                                </span>
                                <ChevronRight
                                    aria-hidden
                                    className="-ml-1 size-4 shrink-0 text-muted-foreground"
                                />
                            </li>
                        ))}
                    </ul>
                    <button
                        type="button"
                        onClick={() => setEditing('new')}
                        className="flex h-14 w-full items-center gap-2.5 px-4 text-[0.9375rem] font-medium transition-colors hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:px-5"
                    >
                        <Plus className="size-5 text-muted-foreground" />
                        {t('New rule')}
                    </button>
                </div>
            )}

            {blocks.length > 0 && <BlockedSenders blocks={blocks} />}

            <Dialog
                open={opened !== null}
                onOpenChange={(o) => !o && setOpenId(null)}
            >
                <DialogContent className="lg:max-w-md">
                    {opened && (
                        <RuleDetails
                            rule={opened}
                            devices={devices}
                            types={types}
                            onEdit={next(setEditing)}
                            onTest={next(setTesting)}
                            onRemove={next(setRemoving)}
                        />
                    )}
                </DialogContent>
            </Dialog>

            {editing !== null && (
                <RuleDialog
                    rule={editing === 'new' ? null : editing}
                    devices={devices}
                    types={types}
                    priorities={priorities}
                    defaultKeywords={defaultKeywords}
                    onClose={() => setEditing(null)}
                />
            )}

            {testing !== null && (
                <TestRuleDialog
                    rule={testing}
                    types={types}
                    onClose={() => setTesting(null)}
                />
            )}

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
                                'Lines linked to this rule will have auto-tickets turned off. Existing tickets stay as they are.',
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
                                router.delete(
                                    `/settings/auto-tickets/${removing.id}`,
                                    {
                                        preserveScroll: true,
                                        onFinish: () => setRemoving(null),
                                    },
                                )
                            }
                        >
                            {t('Remove rule')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

/** Senders whose messages never open a ticket, blocked from a ticket's menu. */
function BlockedSenders({ blocks }: { blocks: TicketBlock[] }) {
    return (
        <section>
            <h2 className="font-semibold">{t('Blocked senders')}</h2>
            <p className="mt-0.5 max-w-prose text-[0.9375rem] text-muted-foreground">
                {t(
                    'Their messages still come in, but never open a ticket by themselves.',
                )}
            </p>
            <ul className="mt-3 divide-y overflow-hidden rounded-2xl border bg-card">
                {blocks.map((b) => {
                    const sender = /^\d+$/.test(b.sender)
                        ? formatPhone(b.sender)
                        : b.sender;
                    const date = listTime(b.blocked_at);

                    return (
                        <li
                            key={b.id}
                            className="flex items-center gap-3 px-4 py-3.5 sm:px-5"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-base leading-snug font-medium">
                                    {b.name ?? sender}
                                </p>
                                <p className="truncate text-sm text-muted-foreground tabular-nums">
                                    {sender}
                                </p>
                                <p className="truncate text-sm text-muted-foreground tabular-nums">
                                    {b.blocked_by
                                        ? t('Blocked by :name, :date', {
                                              name: b.blocked_by,
                                              date,
                                          })
                                        : t('Blocked :date', { date })}
                                </p>
                            </div>
                            <Button
                                variant="ghost"
                                className="h-10 px-2.5 text-muted-foreground"
                                aria-label={t('Unblock :name', {
                                    name: b.name ?? sender,
                                })}
                                onClick={() =>
                                    router.delete(
                                        `/settings/auto-tickets/blocked/${b.id}`,
                                        keep,
                                    )
                                }
                            >
                                {t('Unblock')}
                            </Button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

/** One rule: what it does, the lines it works on, and what can be done with it. */
function RuleDetails({
    rule,
    devices,
    types,
    onEdit,
    onTest,
    onRemove,
}: {
    rule: TicketRule;
    devices: Device[];
    types: TicketTypes;
    onEdit: () => void;
    onTest: () => void;
    onRemove: () => void;
}) {
    const linked = devices.filter((d) => rule.device_ids.includes(d.id));
    const type = rule.default_type
        ? (types[rule.default_type] ?? rule.default_type)
        : t('None');

    return (
        <>
            <div className="pr-8">
                <DialogTitle className="text-xl leading-snug">
                    {rule.name}
                </DialogTitle>
                <DialogDescription className="mt-1 text-[0.9375rem]">
                    {rule.enabled ? t('On') : t('Off')}
                    {', '}
                    {tn(
                        rule.tickets_count,
                        ':count ticket opened so far',
                        ':count tickets opened so far',
                    )}
                </DialogDescription>
            </div>

            {linked.length > 0 && (
                <section>
                    <h3 className="font-semibold">{t('Lines')}</h3>
                    <div className="mt-1 divide-y">
                        {linked.map((line) => (
                            <SwitchRow
                                key={line.id}
                                title={
                                    <span className="flex items-center gap-2.5">
                                        <LineDot
                                            color={line.color}
                                            className="size-3"
                                        />
                                        {line.name}
                                    </span>
                                }
                                on={line.auto_ticket_enabled}
                                onFlip={() =>
                                    router.patch(
                                        `/lines/${line.id}/auto-ticket`,
                                        {
                                            auto_ticket_enabled:
                                                !line.auto_ticket_enabled,
                                        },
                                        keep,
                                    )
                                }
                            />
                        ))}
                    </div>
                </section>
            )}

            <dl className="divide-y border-t text-[0.9375rem]">
                <Fact label={t('Personal messages')}>
                    {rule.direct_enabled ? t('Yes') : t('No')}
                </Fact>
                <Fact label={t('Group messages')}>
                    {rule.group_enabled ? t('When mentioned') : t('No')}
                </Fact>
                <Fact label={t('Keywords')}>{rule.keywords.length}</Fact>
                <Fact label={t('Ticket type')}>
                    {rule.auto_detect_type ? t('From the message') : type}
                </Fact>
                <Fact label={t('Priority')}>
                    {rule.auto_detect_priority
                        ? t('From the message')
                        : PRIORITY[rule.default_priority].label}
                </Fact>
            </dl>

            <div className="-mx-3 grid">
                <button type="button" className={panelAction} onClick={onEdit}>
                    <Pencil />
                    {linked.length > 0 ? t('Edit') : t('Edit and choose lines')}
                </button>
                <button type="button" className={panelAction} onClick={onTest}>
                    <FlaskConical />
                    {t('Try it with a message')}
                </button>
                <button
                    type="button"
                    className={panelDanger}
                    onClick={onRemove}
                >
                    <Trash2 />
                    {t('Remove rule')}
                </button>
            </div>
        </>
    );
}

const box =
    'w-full rounded-xl border border-input bg-background/50 px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 lg:text-[0.9375rem]';

const quiet =
    'inline-flex min-h-10 items-center rounded-lg text-[0.9375rem] font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

/** A word that a tap takes away. */
function Word({ word, onRemove }: { word: string; onRemove: () => void }) {
    return (
        <button
            type="button"
            aria-label={t('Remove :word', { word })}
            onClick={onRemove}
            className="group/word inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-foreground/[0.05] py-1 pr-2.5 pl-3.5 text-left text-[0.9375rem] transition-colors hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
            <span className="min-w-0 break-words">{word}</span>
            <X className="size-3.5 shrink-0 text-muted-foreground group-hover/word:text-destructive" />
        </button>
    );
}

function RuleDialog({
    rule,
    devices,
    types,
    priorities,
    defaultKeywords,
    onClose,
}: {
    rule: TicketRule | null;
    devices: Device[];
    types: TicketTypes;
    priorities: TicketPriority[];
    defaultKeywords: string[];
    onClose: () => void;
}) {
    const [tab, setTab] = useState<RuleTab>('triggers');
    const [keywords, setKeywords] = useState<string[]>(
        rule ? rule.keywords : defaultKeywords,
    );
    const [aliases, setAliases] = useState<string[]>(
        rule ? rule.mention_aliases : ['it', 'support'],
    );
    const [aliasDraft, setAliasDraft] = useState('');
    const [keywordDraft, setKeywordDraft] = useState('');
    const [bulkEdit, setBulkEdit] = useState(false);
    const [bulkText, setBulkText] = useState('');

    const form = useForm({
        name: rule?.name ?? '',
        enabled: rule?.enabled ?? true,
        direct_enabled: rule?.direct_enabled ?? true,
        group_enabled: rule?.group_enabled ?? true,
        keywords: rule ? rule.keywords : defaultKeywords,
        mention_aliases: rule ? rule.mention_aliases : ['it', 'support'],
        default_priority: (rule?.default_priority ??
            'normal') as TicketPriority,
        default_type: rule?.default_type ?? '',
        auto_detect_type: rule?.auto_detect_type ?? true,
        auto_detect_priority: rule?.auto_detect_priority ?? true,
        device_ids: rule?.device_ids ?? ([] as number[]),
    });

    const query = keywordDraft.trim().toLowerCase();
    const found = keywords.filter((k) => k.includes(query));

    const toggleDevice = (id: number) => {
        const next = form.data.device_ids.includes(id)
            ? form.data.device_ids.filter((x) => x !== id)
            : [...form.data.device_ids, id];
        form.setData('device_ids', next);
    };

    const addAliases = () => {
        const incoming = parseList(aliasDraft, true);
        if (incoming.length === 0) {
            return;
        }
        setAliases((prev) => Array.from(new Set([...prev, ...incoming])));
        setAliasDraft('');
    };

    const addKeywords = () => {
        const incoming = parseList(keywordDraft);
        if (incoming.length === 0) {
            return;
        }
        setKeywords((prev) => Array.from(new Set([...incoming, ...prev])));
        setKeywordDraft('');
    };

    const toggleBulkMode = () => {
        if (bulkEdit) {
            setKeywords(parseList(bulkText));
            setBulkEdit(false);
        } else {
            setBulkText(keywords.join(', '));
            setBulkEdit(true);
        }
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const finalKeywords = bulkEdit ? parseList(bulkText) : keywords;
        const pendingAliases = parseList(aliasDraft, true);
        const finalAliases = Array.from(
            new Set([...aliases, ...pendingAliases]),
        );

        form.transform((data) => ({
            ...data,
            keywords: finalKeywords,
            mention_aliases: finalAliases,
            default_type: data.default_type || null,
        }));

        const opts = { preserveScroll: true, onSuccess: onClose };
        if (rule) {
            form.patch(`/settings/auto-tickets/${rule.id}`, opts);
        } else {
            form.post('/settings/auto-tickets', opts);
        }
    };

    const activeKeywordCount = bulkEdit
        ? parseList(bulkText).length
        : keywords.length;

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                className="flex h-[92dvh] flex-col gap-0 overflow-hidden p-0 lg:h-[min(46rem,88dvh)] lg:max-w-xl"
                onOpenAutoFocus={(e) => rule && e.preventDefault()}
            >
                <form
                    onSubmit={submit}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <div className="shrink-0 px-5 pt-6 pb-4 sm:px-6">
                        <DialogTitle className="pr-8">
                            {rule ? t('Edit rule') : t('New rule')}
                        </DialogTitle>
                        <DialogDescription className="sr-only">
                            {t('When a message opens a ticket, and what kind')}
                        </DialogDescription>
                        <Input
                            id="rule-name"
                            aria-label={t('Rule name')}
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            placeholder={t('Rule name')}
                            maxLength={60}
                            required
                            className="mt-4 h-12 text-base lg:h-10"
                        />
                        <InputError message={form.errors.name} />
                        <Segmented
                            id="rule-tab"
                            label={t('Parts of the rule')}
                            large
                            className="mt-3 w-full"
                            value={tab}
                            options={[
                                { key: 'triggers', label: t('When') },
                                {
                                    key: 'keywords',
                                    label: t('Keywords'),
                                    count: activeKeywordCount,
                                },
                                {
                                    key: 'classification',
                                    label: t('Ticket'),
                                },
                            ]}
                            onChange={setTab}
                        />
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto border-t px-5 py-4 sm:px-6">
                        {tab === 'triggers' && (
                            <>
                                <h3 className="font-semibold">{t('Lines')}</h3>
                                {devices.length === 0 ? (
                                    <p className="mt-2 text-[0.9375rem] text-muted-foreground">
                                        {t('No lines yet.')}{' '}
                                        <Link
                                            href="/settings/lines"
                                            className="font-medium text-foreground underline underline-offset-4"
                                        >
                                            {t('Add a line')}
                                        </Link>
                                    </p>
                                ) : (
                                    <div className="mt-2 grid gap-2">
                                        {devices.map((line) => (
                                            <LineChoice
                                                key={line.id}
                                                line={line}
                                                on={form.data.device_ids.includes(
                                                    line.id,
                                                )}
                                                other={
                                                    line.ticket_rule_id &&
                                                    line.ticket_rule_id !==
                                                        rule?.id
                                                        ? line.ticket_rule_name
                                                        : null
                                                }
                                                onPick={() =>
                                                    toggleDevice(line.id)
                                                }
                                            />
                                        ))}
                                    </div>
                                )}

                                <h3 className="mt-6 font-semibold">
                                    {t('Which messages')}
                                </h3>
                                <SwitchRow
                                    title={t('Personal messages')}
                                    hint={t('Any message with a keyword')}
                                    on={form.data.direct_enabled}
                                    onFlip={() =>
                                        form.setData(
                                            'direct_enabled',
                                            !form.data.direct_enabled,
                                        )
                                    }
                                />
                                <SwitchRow
                                    title={t('Group messages')}
                                    hint={t(
                                        'Only when the message also mentions you',
                                    )}
                                    className="border-t"
                                    on={form.data.group_enabled}
                                    onFlip={() =>
                                        form.setData(
                                            'group_enabled',
                                            !form.data.group_enabled,
                                        )
                                    }
                                />
                                {form.data.group_enabled && (
                                    <div className="border-t pt-4">
                                        <Label
                                            htmlFor="rule-alias"
                                            className="text-[0.9375rem]"
                                        >
                                            {t('Names that count as you')}
                                        </Label>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            {t(
                                                'Your number and a real WhatsApp mention always count.',
                                            )}
                                        </p>
                                        <AddWord
                                            id="rule-alias"
                                            value={aliasDraft}
                                            placeholder={t(
                                                'For example: admin',
                                            )}
                                            onChange={setAliasDraft}
                                            onAdd={addAliases}
                                        />
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            {aliases.map((alias) => (
                                                <Word
                                                    key={alias}
                                                    word={`@${alias}`}
                                                    onRemove={() =>
                                                        setAliases((prev) =>
                                                            prev.filter(
                                                                (a) =>
                                                                    a !== alias,
                                                            ),
                                                        )
                                                    }
                                                />
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        {tab === 'keywords' && (
                            <>
                                {bulkEdit ? (
                                    <>
                                        <Label
                                            htmlFor="rule-keywords"
                                            className="text-[0.9375rem]"
                                        >
                                            {t(
                                                'One keyword on each line, or commas between them',
                                            )}
                                        </Label>
                                        <textarea
                                            id="rule-keywords"
                                            rows={12}
                                            value={bulkText}
                                            onChange={(e) =>
                                                setBulkText(e.target.value)
                                            }
                                            className={cn(box, 'mt-2')}
                                        />
                                    </>
                                ) : (
                                    <>
                                        <AddWord
                                            label={t('Search or add a keyword')}
                                            value={keywordDraft}
                                            placeholder={t(
                                                'Search or add a keyword',
                                            )}
                                            onChange={setKeywordDraft}
                                            onAdd={addKeywords}
                                        />
                                        {found.length > 0 ? (
                                            <div className="mt-4 flex flex-wrap gap-2">
                                                {found.map((word) => (
                                                    <Word
                                                        key={word}
                                                        word={word}
                                                        onRemove={() =>
                                                            setKeywords(
                                                                (prev) =>
                                                                    prev.filter(
                                                                        (k) =>
                                                                            k !==
                                                                            word,
                                                                    ),
                                                            )
                                                        }
                                                    />
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="py-8 text-center text-[0.9375rem] text-muted-foreground">
                                                {query
                                                    ? t(
                                                          'Not in the list yet. Press Add to put it in.',
                                                      )
                                                    : t('No keywords yet')}
                                            </p>
                                        )}
                                    </>
                                )}
                                <InputError message={form.errors.keywords} />
                                <div className="mt-4 flex flex-wrap gap-x-6 border-t pt-2">
                                    <button
                                        type="button"
                                        className={quiet}
                                        onClick={toggleBulkMode}
                                    >
                                        {bulkEdit
                                            ? t('Back to the list')
                                            : t('Edit as text')}
                                    </button>
                                    <button
                                        type="button"
                                        className={quiet}
                                        onClick={() => {
                                            setKeywords(defaultKeywords);
                                            setBulkText(
                                                defaultKeywords.join(', '),
                                            );
                                        }}
                                    >
                                        {t('Restore defaults')}
                                    </button>
                                </div>
                            </>
                        )}

                        {tab === 'classification' && (
                            <>
                                <SwitchRow
                                    className="pt-0"
                                    title={t('Find the type from the message')}
                                    on={form.data.auto_detect_type}
                                    onFlip={() =>
                                        form.setData(
                                            'auto_detect_type',
                                            !form.data.auto_detect_type,
                                        )
                                    }
                                />
                                <Pick
                                    id="rule-type"
                                    label={
                                        form.data.auto_detect_type
                                            ? t('Type when none is found')
                                            : t('Ticket type')
                                    }
                                    value={form.data.default_type}
                                    options={[
                                        ['', t('None')],
                                        ...Object.entries(types),
                                    ]}
                                    onPick={(v) =>
                                        form.setData('default_type', v)
                                    }
                                />
                                <SwitchRow
                                    className="mt-6 border-t pt-5"
                                    title={t(
                                        'Raise the priority of urgent messages',
                                    )}
                                    hint={t(
                                        'For words like urgent, segera or kecemasan',
                                    )}
                                    on={form.data.auto_detect_priority}
                                    onFlip={() =>
                                        form.setData(
                                            'auto_detect_priority',
                                            !form.data.auto_detect_priority,
                                        )
                                    }
                                />
                                <Pick
                                    id="rule-priority"
                                    label={
                                        form.data.auto_detect_priority
                                            ? t('Priority of the others')
                                            : t('Priority')
                                    }
                                    value={form.data.default_priority}
                                    options={priorities.map((p) => [
                                        p,
                                        PRIORITY[p].label,
                                    ])}
                                    onPick={(v) =>
                                        form.setData(
                                            'default_priority',
                                            v as TicketPriority,
                                        )
                                    }
                                />
                            </>
                        )}
                    </div>

                    <div className="shrink-0 border-t px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
                        <Button
                            type="submit"
                            className="h-12 w-full lg:h-10"
                            disabled={
                                form.processing ||
                                !form.data.name.trim() ||
                                activeKeywordCount === 0
                            }
                        >
                            {rule ? t('Save changes') : t('Create rule')}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function AddWord({
    id,
    label,
    value,
    placeholder,
    onChange,
    onAdd,
}: {
    id?: string;
    label?: string;
    value: string;
    placeholder: string;
    onChange: (value: string) => void;
    onAdd: () => void;
}) {
    return (
        <div className={cn('flex gap-2', id && 'mt-3')}>
            <Input
                id={id}
                aria-label={label}
                value={value}
                placeholder={placeholder}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        onAdd();
                    }
                }}
                className="h-11 min-w-0 flex-1 lg:h-10"
            />
            <Button
                type="button"
                variant="outline"
                className="h-11 lg:h-10"
                onClick={onAdd}
                disabled={!value.trim()}
            >
                {t('Add')}
            </Button>
        </div>
    );
}

function LineChoice({
    line,
    on,
    other,
    onPick,
}: {
    line: Device;
    on: boolean;
    /** Another rule this line would leave. */
    other?: string | null;
    onPick: () => void;
}) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={onPick}
            className={cn(
                'flex min-h-14 items-center gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                on
                    ? 'border-primary bg-primary/[0.06]'
                    : 'hover:bg-foreground/[0.025]',
            )}
        >
            <LineDot color={line.color} className="size-3" />
            <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{line.name}</span>
                {other && (
                    <span className="block text-sm text-muted-foreground">
                        {t('Uses :rule now', { rule: other })}
                    </span>
                )}
            </span>
            {on && <Check className="size-5 text-primary" />}
        </button>
    );
}

function Pick({
    id,
    label,
    value,
    options,
    onPick,
}: {
    id: string;
    label: string;
    value: string;
    options: [string, string][];
    onPick: (value: string) => void;
}) {
    return (
        <div className="grid gap-2">
            <Label
                htmlFor={id}
                className="text-[0.9375rem] text-muted-foreground"
            >
                {label}
            </Label>
            <select
                id={id}
                value={value}
                onChange={(e) => onPick(e.target.value)}
                className="h-12 rounded-xl border border-input bg-card px-3 text-base lg:h-10 lg:text-[0.9375rem]"
            >
                {options.map(([key, name]) => (
                    <option key={key} value={key}>
                        {name}
                    </option>
                ))}
            </select>
        </div>
    );
}

/** Try a message on a rule: nothing is saved or sent. */
function TestRuleDialog({
    rule,
    types,
    onClose,
}: {
    rule: TicketRule;
    types: TicketTypes;
    onClose: () => void;
}) {
    const [text, setText] = useState('');
    const [isGroup, setIsGroup] = useState(false);
    const [mentionedByGateway, setMentionedByGateway] = useState(false);
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState<TestResult | null>(null);

    const runTest = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!text.trim()) {
            return;
        }
        setRunning(true);
        try {
            const res = await api<TestResult>(
                `/settings/auto-tickets/${rule.id}/test`,
                'POST',
                {
                    text,
                    is_group: isGroup,
                    mentioned_by_gateway: isGroup && mentionedByGateway,
                },
            );
            setResult(res);
        } finally {
            setRunning(false);
        }
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="lg:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {t('Try :name', { name: rule.name })}
                    </DialogTitle>
                    <DialogDescription>
                        {t(
                            'Try a sample message to see whether it would open a ticket. Nothing is saved or sent.',
                        )}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={runTest} className="space-y-4">
                    <Segmented
                        id="test-where"
                        label={t('Where the message is')}
                        large
                        className="w-full"
                        value={isGroup ? 'group' : 'personal'}
                        options={[
                            { key: 'personal', label: t('Personal') },
                            { key: 'group', label: t('Group') },
                        ]}
                        onChange={(key) => {
                            setIsGroup(key === 'group');
                            setResult(null);
                        }}
                    />

                    {isGroup && (
                        <SwitchRow
                            className="min-h-0 py-0"
                            title={t('With a real WhatsApp mention')}
                            on={mentionedByGateway}
                            onFlip={() => setMentionedByGateway((on) => !on)}
                        />
                    )}

                    <div className="grid gap-1.5">
                        <Label htmlFor="test-message">
                            {t('Sample message')}
                        </Label>
                        <textarea
                            id="test-message"
                            rows={3}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder={
                                isGroup
                                    ? t(
                                          '@admin my parcel has not arrived, urgent please',
                                      )
                                    : t(
                                          'Hi, I have paid but there is no receipt yet',
                                      )
                            }
                            className={box}
                        />
                    </div>

                    {result && (
                        <div
                            className={cn(
                                'rounded-xl p-4 text-[0.9375rem]',
                                result.matched
                                    ? 'bg-(--ok)/10'
                                    : 'bg-foreground/[0.05]',
                            )}
                        >
                            <div className="flex items-center gap-2 font-medium">
                                {result.matched ? (
                                    <>
                                        <CheckCircle2 className="size-5 text-(--ok)" />
                                        {t('Would open a ticket')}
                                    </>
                                ) : (
                                    <>
                                        <XCircle className="size-5 text-muted-foreground" />
                                        {t('Would not open a ticket')}
                                    </>
                                )}
                            </div>
                            <p className="mt-1 text-muted-foreground">
                                {result.reason}
                            </p>
                            {result.matched && (
                                <dl className="mt-3 grid gap-2">
                                    <div>
                                        <dt className="text-muted-foreground">
                                            {t('Subject')}
                                        </dt>
                                        <dd className="font-medium">
                                            {result.subject}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-muted-foreground">
                                            {t('Priority & type')}
                                        </dt>
                                        <dd className="font-medium">
                                            {PRIORITY[result.priority].label}
                                            {result.type
                                                ? ` · ${types[result.type] ?? result.type}`
                                                : ''}
                                        </dd>
                                    </div>
                                </dl>
                            )}
                        </div>
                    )}

                    <Button
                        type="submit"
                        className="h-12 w-full lg:h-10"
                        disabled={running || !text.trim()}
                    >
                        {t('Try it')}
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
    );
}
