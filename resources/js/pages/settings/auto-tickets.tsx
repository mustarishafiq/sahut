import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    AtSign,
    Check,
    CheckCircle2,
    FlaskConical,
    Hash,
    MessageSquare,
    Pencil,
    Plus,
    RotateCcw,
    Search,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    Users,
    X,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { LineDot } from '@/components/chat/line';
import { PRIORITY } from '@/components/chat/ticket';
import type { TicketTypes } from '@/components/chat/ticket';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { api } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Device, TicketPriority, TicketRule } from '@/types/chat';
import { t, tn } from '@/lib/i18n';

type Props = {
    rules: TicketRule[];
    devices: Device[];
    types: TicketTypes;
    priorities: TicketPriority[];
    defaultKeywords: string[];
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

/** Multi-configuration auto-ticket rules: keywords, group mentions, and linked lines. */
export default function AutoTickets({
    rules,
    devices,
    types,
    priorities,
    defaultKeywords,
}: Props) {
    const [editing, setEditing] = useState<TicketRule | 'new' | null>(null);
    const [testing, setTesting] = useState<TicketRule | null>(null);
    const [removing, setRemoving] = useState<TicketRule | null>(null);

    const deviceById = new Map(devices.map((d) => [d.id, d]));
    const activeRulesCount = rules.filter((r) => r.enabled).length;
    const activeLinesCount = devices.filter(
        (d) => d.ticket_rule_id !== null && d.auto_ticket_enabled,
    ).length;
    const totalAutoTickets = rules.reduce((sum, r) => sum + r.tickets_count, 0);

    const toggleLine = (line: Device) => {
        router.patch(
            `/lines/${line.id}/auto-ticket`,
            { auto_ticket_enabled: !line.auto_ticket_enabled },
            { preserveScroll: true },
        );
    };

    return (
        <>
            <Head title={t('Auto-tickets')} />

            <div className="space-y-6">
                <div className="flex items-start justify-between gap-4 max-sm:flex-col">
                    <div className="min-w-0 flex-1">
                        <p className="max-w-prose text-sm text-muted-foreground">
                            {t(
                                'A message with one of your keywords opens a ticket by itself. In groups, the line has to be mentioned too. The customer sees nothing.',
                            )}
                        </p>
                    </div>
                    <Button
                        className="shrink-0 max-sm:w-full"
                        onClick={() => setEditing('new')}
                    >
                        <Plus />
                        {t('New rule')}
                    </Button>
                </div>

                {/* Compact status strip */}
                <div className="grid grid-cols-3 divide-x rounded-2xl border bg-card">
                    <div className="px-4 py-3">
                        <p className="text-[11px] text-muted-foreground">
                            {t('Active rules')}
                        </p>
                        <p className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums">
                            {activeRulesCount}
                            <span className="ml-1 text-xs font-normal text-muted-foreground">
                                / {rules.length}
                            </span>
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[11px] text-muted-foreground">
                            {t('Lines turned on')}
                        </p>
                        <p className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums">
                            {activeLinesCount}
                            <span className="ml-1 text-xs font-normal text-muted-foreground">
                                / {devices.length}
                            </span>
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[11px] text-muted-foreground">
                            {t('Tickets opened')}
                        </p>
                        <p className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums">
                            {totalAutoTickets}
                        </p>
                    </div>
                </div>

                {rules.length === 0 ? (
                    <div className="rounded-2xl border border-dashed bg-card/60 px-6 py-12 text-center">
                        <Sparkles className="mx-auto size-6 text-muted-foreground/60" />
                        <p className="mt-3 text-sm font-medium">
                            {t('No auto-ticket rules yet')}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t(
                                'Create a rule with pre-populated keywords, then link it to any line, WhatsApp or email.',
                            )}
                        </p>
                        <Button
                            className="mt-4"
                            size="sm"
                            onClick={() => setEditing('new')}
                        >
                            <Plus />
                            {t('New rule')}
                        </Button>
                    </div>
                ) : (
                    <ul className="space-y-4">
                        {rules.map((rule) => {
                            const linked = rule.device_ids
                                .map((id) => deviceById.get(id))
                                .filter((d): d is Device => Boolean(d));
                            const previewKeywords = rule.keywords.slice(0, 6);
                            const moreKeywords = Math.max(
                                0,
                                rule.keywords.length - previewKeywords.length,
                            );

                            return (
                                <li
                                    key={rule.id}
                                    className="overflow-hidden rounded-2xl border bg-card"
                                >
                                    {/* Card header */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span
                                                className={cn(
                                                    'grid size-8 shrink-0 place-items-center rounded-xl',
                                                    rule.enabled
                                                        ? 'bg-primary/10 text-primary'
                                                        : 'bg-foreground/[0.05] text-muted-foreground',
                                                )}
                                            >
                                                <Sparkles className="size-4" />
                                            </span>
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h2 className="truncate text-sm font-semibold">
                                                        {rule.name}
                                                    </h2>
                                                    <span
                                                        className={cn(
                                                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
                                                            rule.enabled
                                                                ? 'bg-(--ok)/12 text-(--ok)'
                                                                : 'bg-foreground/[0.06] text-muted-foreground',
                                                        )}
                                                    >
                                                        <span
                                                            className={cn(
                                                                'size-1.5 rounded-full',
                                                                rule.enabled
                                                                    ? 'bg-(--ok)'
                                                                    : 'bg-muted-foreground/50',
                                                            )}
                                                        />
                                                        {rule.enabled
                                                            ? t('Active')
                                                            : t('Paused')}
                                                    </span>
                                                    {rule.tickets_count > 0 && (
                                                        <span className="text-xs text-muted-foreground tabular-nums">
                                                            ·{' '}
                                                            {tn(
                                                                rule.tickets_count,
                                                                ':count ticket',
                                                                ':count tickets',
                                                            )}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-1.5">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setTesting(rule)}
                                            >
                                                <FlaskConical />
                                                {t('Test')}
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setEditing(rule)}
                                            >
                                                <Pencil />
                                                {t('Edit')}
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="size-8 text-muted-foreground hover:text-destructive"
                                                aria-label={t('Remove :name', {
                                                    name: rule.name,
                                                })}
                                                onClick={() =>
                                                    setRemoving(rule)
                                                }
                                            >
                                                <Trash2 className="size-4" />
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Card details */}
                                    <div className="grid gap-4 border-t px-5 py-4 sm:grid-cols-2">
                                        <div className="space-y-2">
                                            <p className="text-[11px] font-medium text-muted-foreground">
                                                {t('Triggers & mentions')}
                                            </p>
                                            <div className="flex flex-wrap gap-1.5">
                                                <span
                                                    className={cn(
                                                        'inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs',
                                                        rule.direct_enabled
                                                            ? 'bg-background text-foreground'
                                                            : 'bg-foreground/[0.03] text-muted-foreground line-through',
                                                    )}
                                                >
                                                    <MessageSquare className="size-3.5 text-muted-foreground" />
                                                    {t('Personal')}
                                                </span>
                                                <span
                                                    className={cn(
                                                        'inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs',
                                                        rule.group_enabled
                                                            ? 'bg-background text-foreground'
                                                            : 'bg-foreground/[0.03] text-muted-foreground line-through',
                                                    )}
                                                >
                                                    <Users className="size-3.5 text-muted-foreground" />
                                                    {t('Group mentions')}
                                                </span>
                                            </div>
                                            {rule.group_enabled &&
                                                rule.mention_aliases.length >
                                                    0 && (
                                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                                        {rule.mention_aliases.map(
                                                            (alias) => (
                                                                <span
                                                                    key={alias}
                                                                    className="rounded-full bg-foreground/[0.05] px-2 py-0.5 text-[11px] text-muted-foreground"
                                                                >
                                                                    @{alias}
                                                                </span>
                                                            ),
                                                        )}
                                                    </div>
                                                )}
                                        </div>

                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-[11px] font-medium text-muted-foreground">
                                                    {t(
                                                        'Keywords & classification',
                                                    )}
                                                </p>
                                                <span className="text-[11px] text-muted-foreground tabular-nums">
                                                    {tn(
                                                        rule.keywords.length,
                                                        ':count keyword',
                                                        ':count keywords',
                                                    )}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap gap-1">
                                                {previewKeywords.map((word) => (
                                                    <span
                                                        key={word}
                                                        className="rounded-full border bg-background px-2 py-0.5 text-[11px] text-foreground/85"
                                                    >
                                                        {word}
                                                    </span>
                                                ))}
                                                {moreKeywords > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setEditing(rule)
                                                        }
                                                        className="rounded-full bg-foreground/[0.05] px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-foreground/[0.1] hover:text-foreground"
                                                    >
                                                        {t(
                                                            '+:morekeywords more',
                                                            {
                                                                morekeywords:
                                                                    moreKeywords,
                                                            },
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-muted-foreground">
                                                {rule.auto_detect_type
                                                    ? t('Auto type')
                                                    : rule.default_type
                                                      ? (types[
                                                            rule.default_type
                                                        ] ?? rule.default_type)
                                                      : t('No default type')}
                                                {' · '}
                                                {rule.auto_detect_priority
                                                    ? t(
                                                          'Auto priority (:label fallback)',
                                                          {
                                                              label: PRIORITY[
                                                                  rule
                                                                      .default_priority
                                                              ].label,
                                                          },
                                                      )
                                                    : t(':label priority', {
                                                          label: PRIORITY[
                                                              rule
                                                                  .default_priority
                                                          ].label,
                                                      })}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Card footer: linked lines */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-background/50 px-5 py-3">
                                        {linked.length === 0 ? (
                                            <>
                                                <span className="text-xs text-muted-foreground">
                                                    {t(
                                                        'Not linked to any line yet.',
                                                    )}
                                                </span>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-7 px-2.5 text-xs"
                                                    onClick={() =>
                                                        setEditing(rule)
                                                    }
                                                >
                                                    <Plus className="size-3.5" />
                                                    {t('Link lines')}
                                                </Button>
                                            </>
                                        ) : (
                                            <>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {linked.map((line) => {
                                                        const on =
                                                            line.auto_ticket_enabled &&
                                                            rule.enabled;
                                                        return (
                                                            <button
                                                                key={line.id}
                                                                type="button"
                                                                role="switch"
                                                                aria-checked={
                                                                    line.auto_ticket_enabled
                                                                }
                                                                data-line={
                                                                    line.color
                                                                }
                                                                onClick={() =>
                                                                    toggleLine(
                                                                        line,
                                                                    )
                                                                }
                                                                title={
                                                                    line.auto_ticket_enabled
                                                                        ? t(
                                                                              'Turn auto-tickets off for :name',
                                                                              {
                                                                                  name: line.name,
                                                                              },
                                                                          )
                                                                        : t(
                                                                              'Turn auto-tickets on for :name',
                                                                              {
                                                                                  name: line.name,
                                                                              },
                                                                          )
                                                                }
                                                                className={cn(
                                                                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                                                    on
                                                                        ? 'border-(--line)/35 bg-(--line-soft) text-foreground'
                                                                        : 'bg-card text-muted-foreground hover:text-foreground',
                                                                )}
                                                            >
                                                                <LineDot
                                                                    color={
                                                                        line.color
                                                                    }
                                                                />
                                                                <span className="font-medium">
                                                                    {line.name}
                                                                </span>
                                                                <span
                                                                    className={cn(
                                                                        'rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                                                                        line.auto_ticket_enabled
                                                                            ? 'bg-(--ok)/15 text-(--ok)'
                                                                            : 'bg-foreground/[0.06] text-muted-foreground',
                                                                    )}
                                                                >
                                                                    {line.auto_ticket_enabled
                                                                        ? t(
                                                                              'On',
                                                                          )
                                                                        : t(
                                                                              'Off',
                                                                          )}
                                                                </span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                                <Link
                                                    href="/settings/lines"
                                                    className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                                                >
                                                    {t('Manage lines')}
                                                </Link>
                                            </>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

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
    const [keywordQuery, setKeywordQuery] = useState('');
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

    const filteredKeywords = useMemo(() => {
        const q = keywordQuery.trim().toLowerCase();
        if (!q) {
            return keywords;
        }

        return keywords.filter((k) => k.toLowerCase().includes(q));
    }, [keywords, keywordQuery]);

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

    const tabs: {
        id: RuleTab;
        label: string;
        count?: number;
        icon: typeof MessageSquare;
    }[] = [
        {
            id: 'triggers',
            label: t('Triggers & lines'),
            count: form.data.device_ids.length,
            icon: MessageSquare,
        },
        {
            id: 'keywords',
            label: t('Keywords'),
            count: activeKeywordCount,
            icon: Hash,
        },
        {
            id: 'classification',
            label: t('Classification'),
            icon: SlidersHorizontal,
        },
    ];

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="flex max-h-[88vh] flex-col gap-0 overflow-hidden p-0 lg:max-w-2xl">
                <form
                    onSubmit={submit}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    {/* Fixed header */}
                    <div className="shrink-0 border-b px-6 pt-6 pb-4">
                        <DialogHeader className="pr-8">
                            <DialogTitle>
                                {rule
                                    ? t('Edit :name', { name: rule.name })
                                    : t('New auto-ticket rule')}
                            </DialogTitle>
                            <DialogDescription>
                                {t(
                                    'Configure triggers, linked lines, keywords, and automatic ticket classification.',
                                )}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="mt-4 flex flex-wrap items-center gap-3">
                            <div className="min-w-0 flex-1">
                                <Label htmlFor="rule-name" className="sr-only">
                                    {t('Rule name')}
                                </Label>
                                <Input
                                    id="rule-name"
                                    value={form.data.name}
                                    onChange={(e) =>
                                        form.setData('name', e.target.value)
                                    }
                                    placeholder={t(
                                        'Rule name, such as Delivery questions',
                                    )}
                                    maxLength={60}
                                    required
                                />
                                <InputError message={form.errors.name} />
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={form.data.enabled}
                                onClick={() =>
                                    form.setData('enabled', !form.data.enabled)
                                }
                                className={cn(
                                    'inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                    form.data.enabled
                                        ? 'border-(--ok)/30 bg-(--ok)/12 text-(--ok)'
                                        : 'bg-foreground/[0.04] text-muted-foreground hover:bg-foreground/[0.08]',
                                )}
                            >
                                <span
                                    className={cn(
                                        'size-2 rounded-full',
                                        form.data.enabled
                                            ? 'bg-(--ok)'
                                            : 'bg-muted-foreground/50',
                                    )}
                                />
                                {form.data.enabled ? t('Active') : t('Paused')}
                            </button>
                        </div>

                        {/* Segmented tab bar */}
                        <div
                            role="tablist"
                            className="mt-4 flex gap-1 rounded-xl bg-foreground/[0.04] p-1"
                        >
                            {tabs.map((t) => {
                                const active = tab === t.id;
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => setTab(t.id)}
                                        className={cn(
                                            'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                            active
                                                ? 'bg-card text-foreground shadow-xs'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        <t.icon className="size-3.5 shrink-0" />
                                        <span className="truncate">
                                            {t.label}
                                        </span>
                                        {t.count !== undefined && (
                                            <span
                                                className={cn(
                                                    'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                                                    active
                                                        ? 'bg-foreground/[0.07] text-foreground'
                                                        : 'bg-foreground/[0.05] text-muted-foreground',
                                                )}
                                            >
                                                {t.count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Scrollable body */}
                    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                        {tab === 'triggers' && (
                            <div className="space-y-5">
                                <div className="grid gap-2">
                                    <Label>{t('When to open a ticket')}</Label>
                                    <div className="grid gap-2.5 sm:grid-cols-2">
                                        <TriggerCard
                                            icon={MessageSquare}
                                            title={t('Personal messages')}
                                            description={t(
                                                'Any direct message with a trigger keyword.',
                                            )}
                                            checked={form.data.direct_enabled}
                                            onToggle={() =>
                                                form.setData(
                                                    'direct_enabled',
                                                    !form.data.direct_enabled,
                                                )
                                            }
                                        />
                                        <TriggerCard
                                            icon={Users}
                                            title={t('Group messages')}
                                            description={t(
                                                'Only when mentioned together with a keyword.',
                                            )}
                                            checked={form.data.group_enabled}
                                            onToggle={() =>
                                                form.setData(
                                                    'group_enabled',
                                                    !form.data.group_enabled,
                                                )
                                            }
                                        />
                                    </div>
                                </div>

                                {form.data.group_enabled && (
                                    <div className="grid gap-2">
                                        <Label htmlFor="rule-alias-input">
                                            {t('Group mention aliases')}
                                        </Label>
                                        <div className="rounded-xl border bg-background/50 p-3">
                                            <div className="flex gap-2">
                                                <div className="relative flex-1">
                                                    <AtSign className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                                    <Input
                                                        id="rule-alias-input"
                                                        value={aliasDraft}
                                                        onChange={(e) =>
                                                            setAliasDraft(
                                                                e.target.value,
                                                            )
                                                        }
                                                        onKeyDown={(e) => {
                                                            if (
                                                                e.key ===
                                                                    'Enter' ||
                                                                e.key === ','
                                                            ) {
                                                                e.preventDefault();
                                                                addAliases();
                                                            }
                                                        }}
                                                        placeholder={t(
                                                            'Add alias (e.g. admin, support, amir)',
                                                        )}
                                                        className="h-8 pl-8 text-sm"
                                                    />
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8"
                                                    onClick={addAliases}
                                                    disabled={
                                                        !aliasDraft.trim()
                                                    }
                                                >
                                                    <Plus className="size-3.5" />
                                                    {t('Add')}
                                                </Button>
                                            </div>
                                            {aliases.length > 0 && (
                                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                                    {aliases.map((alias) => (
                                                        <span
                                                            key={alias}
                                                            className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium"
                                                        >
                                                            @{alias}
                                                            <button
                                                                type="button"
                                                                aria-label={t(
                                                                    'Remove @:alias',
                                                                    { alias },
                                                                )}
                                                                onClick={() =>
                                                                    setAliases(
                                                                        (
                                                                            prev,
                                                                        ) =>
                                                                            prev.filter(
                                                                                (
                                                                                    a,
                                                                                ) =>
                                                                                    a !==
                                                                                    alias,
                                                                            ),
                                                                    )
                                                                }
                                                                className="rounded-full p-0.5 text-muted-foreground hover:bg-foreground/[0.08] hover:text-foreground"
                                                            >
                                                                <X className="size-3" />
                                                            </button>
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                            <p className="mt-2 text-[11px] text-muted-foreground">
                                                {t(
                                                    'Official WhatsApp tags and @<line number> always count as a mention.',
                                                )}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                <div className="grid gap-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <Label>{t('Linked lines')}</Label>
                                        <span className="text-xs text-muted-foreground tabular-nums">
                                            {t(':count of :counta selected', {
                                                count: form.data.device_ids
                                                    .length,
                                                counta: devices.length,
                                            })}
                                        </span>
                                    </div>
                                    {devices.length === 0 ? (
                                        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                                            {t(
                                                'No lines added yet. Add a WhatsApp line in Settings › Lines first.',
                                            )}
                                        </p>
                                    ) : (
                                        <div className="grid gap-2 sm:grid-cols-2">
                                            {devices.map((line) => {
                                                const checked =
                                                    form.data.device_ids.includes(
                                                        line.id,
                                                    );
                                                const otherRule =
                                                    line.ticket_rule_id &&
                                                    line.ticket_rule_id !==
                                                        rule?.id
                                                        ? line.ticket_rule_name
                                                        : null;

                                                return (
                                                    <button
                                                        key={line.id}
                                                        type="button"
                                                        data-line={line.color}
                                                        onClick={() =>
                                                            toggleDevice(
                                                                line.id,
                                                            )
                                                        }
                                                        className={cn(
                                                            'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                                            checked
                                                                ? 'border-(--line)/40 bg-(--line-soft)'
                                                                : 'bg-card hover:bg-foreground/[0.02]',
                                                        )}
                                                    >
                                                        <span
                                                            className={cn(
                                                                'mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors',
                                                                checked
                                                                    ? 'border-(--line) bg-(--line) text-white'
                                                                    : 'border-input bg-background',
                                                            )}
                                                        >
                                                            {checked && (
                                                                <Check className="size-3" />
                                                            )}
                                                        </span>
                                                        <span className="min-w-0 flex-1">
                                                            <span className="flex items-center gap-1.5 text-sm font-medium">
                                                                <LineDot
                                                                    color={
                                                                        line.color
                                                                    }
                                                                />
                                                                <span className="truncate">
                                                                    {line.name}
                                                                </span>
                                                            </span>
                                                            <span className="mt-0.5 block truncate text-xs text-muted-foreground tabular-nums">
                                                                {line.phone
                                                                    ? `+${line.phone}`
                                                                    : t(
                                                                          'Not linked yet',
                                                                      )}
                                                            </span>
                                                            {otherRule && (
                                                                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                                                                    {t(
                                                                        'Currently on :otherrule',
                                                                        {
                                                                            otherrule:
                                                                                otherRule,
                                                                        },
                                                                    )}
                                                                </span>
                                                            )}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {tab === 'keywords' && (
                            <div className="space-y-3.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs text-muted-foreground">
                                        {t(
                                            'Whole-word matching is used so words like “resitasi” do not trigger “resit”.',
                                        )}
                                    </p>
                                    <div className="flex items-center gap-1.5">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 px-2 text-xs"
                                            onClick={toggleBulkMode}
                                        >
                                            {bulkEdit
                                                ? t('Chip view')
                                                : t('Bulk edit')}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 px-2 text-xs"
                                            onClick={() => {
                                                setKeywords(defaultKeywords);
                                                if (bulkEdit) {
                                                    setBulkText(
                                                        defaultKeywords.join(
                                                            ', ',
                                                        ),
                                                    );
                                                }
                                            }}
                                        >
                                            <RotateCcw className="size-3.5" />
                                            {t('Restore defaults')}
                                        </Button>
                                    </div>
                                </div>

                                {bulkEdit ? (
                                    <div className="grid gap-1.5">
                                        <textarea
                                            id="rule-keywords"
                                            rows={10}
                                            value={bulkText}
                                            onChange={(e) =>
                                                setBulkText(e.target.value)
                                            }
                                            placeholder={t(
                                                'bila sampai, belum terima, resit, rosak, ...',
                                            )}
                                            className="w-full rounded-xl border border-input bg-background/50 px-3 py-2.5 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                                        />
                                        <p className="text-xs text-muted-foreground tabular-nums">
                                            {t(
                                                'Separate with commas or new lines (:count keywords).',
                                                {
                                                    count: parseList(bulkText)
                                                        .length,
                                                },
                                            )}
                                        </p>
                                    </div>
                                ) : (
                                    <>
                                        <div className="grid gap-2 sm:grid-cols-2">
                                            <div className="flex gap-1.5">
                                                <Input
                                                    value={keywordDraft}
                                                    onChange={(e) =>
                                                        setKeywordDraft(
                                                            e.target.value,
                                                        )
                                                    }
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            addKeywords();
                                                        }
                                                    }}
                                                    placeholder={t(
                                                        'Add keyword or phrase…',
                                                    )}
                                                    className="h-8 text-sm"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8 shrink-0"
                                                    onClick={addKeywords}
                                                    disabled={
                                                        !keywordDraft.trim()
                                                    }
                                                >
                                                    <Plus className="size-3.5" />
                                                    {t('Add')}
                                                </Button>
                                            </div>
                                            <div className="relative">
                                                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                                <Input
                                                    value={keywordQuery}
                                                    onChange={(e) =>
                                                        setKeywordQuery(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder={t(
                                                        'Filter keywords…',
                                                    )}
                                                    className="h-8 pr-7 pl-8 text-sm"
                                                />
                                                {keywordQuery && (
                                                    <button
                                                        type="button"
                                                        aria-label={t(
                                                            'Clear filter',
                                                        )}
                                                        onClick={() =>
                                                            setKeywordQuery('')
                                                        }
                                                        className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                                    >
                                                        <X className="size-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="max-h-60 overflow-y-auto rounded-xl border bg-background/50 p-3">
                                            {filteredKeywords.length === 0 ? (
                                                <p className="py-6 text-center text-xs text-muted-foreground">
                                                    {keywords.length === 0
                                                        ? t(
                                                              'No keywords yet. Add one above or restore defaults.',
                                                          )
                                                        : t(
                                                              'No keywords matching ":keywordquery".',
                                                              {
                                                                  keywordquery:
                                                                      keywordQuery,
                                                              },
                                                          )}
                                                </p>
                                            ) : (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {filteredKeywords.map(
                                                        (word) => (
                                                            <span
                                                                key={word}
                                                                className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-0.5 text-xs"
                                                            >
                                                                {word}
                                                                <button
                                                                    type="button"
                                                                    aria-label={t(
                                                                        'Remove :word',
                                                                        {
                                                                            word,
                                                                        },
                                                                    )}
                                                                    onClick={() =>
                                                                        setKeywords(
                                                                            (
                                                                                prev,
                                                                            ) =>
                                                                                prev.filter(
                                                                                    (
                                                                                        k,
                                                                                    ) =>
                                                                                        k !==
                                                                                        word,
                                                                                ),
                                                                        )
                                                                    }
                                                                    className="rounded-full p-0.5 text-muted-foreground hover:bg-foreground/[0.08] hover:text-foreground"
                                                                >
                                                                    <X className="size-3" />
                                                                </button>
                                                            </span>
                                                        ),
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground tabular-nums">
                                            {t(
                                                'Showing :count of :counta keywords',
                                                {
                                                    count: filteredKeywords.length,
                                                    counta: keywords.length,
                                                },
                                            )}
                                        </p>
                                    </>
                                )}
                                <InputError message={form.errors.keywords} />
                            </div>
                        )}

                        {tab === 'classification' && (
                            <div className="space-y-5">
                                <div className="grid gap-2.5">
                                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-background/50 p-3.5 transition-colors hover:bg-foreground/[0.02]">
                                        <Checkbox
                                            checked={form.data.auto_detect_type}
                                            onCheckedChange={(v) =>
                                                form.setData(
                                                    'auto_detect_type',
                                                    Boolean(v),
                                                )
                                            }
                                            className="mt-0.5"
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-medium">
                                                {t('Auto-detect ticket type')}
                                            </span>
                                            <span className="mt-0.5 block text-xs text-muted-foreground">
                                                {t(
                                                    'Categorize the ticket from domain words in the message.',
                                                )}
                                            </span>
                                            <span className="mt-2 flex flex-wrap gap-1">
                                                {Object.entries(types)
                                                    .filter(
                                                        ([k]) => k !== 'other',
                                                    )
                                                    .map(([k, label]) => (
                                                        <span
                                                            key={k}
                                                            className="rounded-full bg-foreground/[0.05] px-2 py-0.5 text-[11px] text-muted-foreground"
                                                        >
                                                            {label}
                                                        </span>
                                                    ))}
                                            </span>
                                        </span>
                                    </label>

                                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-background/50 p-3.5 transition-colors hover:bg-foreground/[0.02]">
                                        <Checkbox
                                            checked={
                                                form.data.auto_detect_priority
                                            }
                                            onCheckedChange={(v) =>
                                                form.setData(
                                                    'auto_detect_priority',
                                                    Boolean(v),
                                                )
                                            }
                                            className="mt-0.5"
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-medium">
                                                {t('Auto-detect priority')}
                                            </span>
                                            <span className="mt-0.5 block text-xs text-muted-foreground">
                                                {t(
                                                    'Escalate to Urgent or High when words like urgent, segera, kecemasan or hari ini juga appear.',
                                                )}
                                            </span>
                                        </span>
                                    </label>
                                </div>

                                <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="rule-priority">
                                            {t('Fallback priority')}
                                        </Label>
                                        <select
                                            id="rule-priority"
                                            value={form.data.default_priority}
                                            onChange={(e) =>
                                                form.setData(
                                                    'default_priority',
                                                    e.target
                                                        .value as TicketPriority,
                                                )
                                            }
                                            className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
                                        >
                                            {priorities.map((p) => (
                                                <option key={p} value={p}>
                                                    {PRIORITY[p].label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="rule-type">
                                            {t('Fallback type')}
                                        </Label>
                                        <select
                                            id="rule-type"
                                            value={form.data.default_type}
                                            onChange={(e) =>
                                                form.setData(
                                                    'default_type',
                                                    e.target.value,
                                                )
                                            }
                                            className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
                                        >
                                            <option value="">
                                                {t('None')}
                                            </option>
                                            {Object.entries(types).map(
                                                ([k, label]) => (
                                                    <option key={k} value={k}>
                                                        {label}
                                                    </option>
                                                ),
                                            )}
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Fixed footer */}
                    <DialogFooter className="shrink-0 border-t bg-card px-6 py-4">
                        <Button type="button" variant="ghost" onClick={onClose}>
                            {t('Cancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={
                                form.processing ||
                                !form.data.name.trim() ||
                                activeKeywordCount === 0
                            }
                        >
                            {rule ? t('Save changes') : t('Create rule')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function TriggerCard({
    icon: Icon,
    title,
    description,
    checked,
    onToggle,
}: {
    icon: typeof MessageSquare;
    title: string;
    description: string;
    checked: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={onToggle}
            className={cn(
                'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                checked
                    ? 'border-primary/35 bg-primary/[0.05]'
                    : 'bg-card hover:bg-foreground/[0.02]',
            )}
        >
            <span
                className={cn(
                    'mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg',
                    checked
                        ? 'bg-primary/12 text-primary'
                        : 'bg-foreground/[0.05] text-muted-foreground',
                )}
            >
                <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{title}</span>
                    <span
                        className={cn(
                            'rounded-full px-2 py-0.5 text-[10px] font-medium',
                            checked
                                ? 'bg-(--ok)/12 text-(--ok)'
                                : 'bg-foreground/[0.06] text-muted-foreground',
                        )}
                    >
                        {checked ? t('On') : t('Off')}
                    </span>
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                    {description}
                </span>
            </span>
        </button>
    );
}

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
                        {t('Test :name', { name: rule.name })}
                    </DialogTitle>
                    <DialogDescription>
                        {t(
                            'Try a sample message to see whether it would open a ticket. Nothing is saved or sent.',
                        )}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={runTest} className="space-y-4">
                    <div className="flex gap-2">
                        <Button
                            type="button"
                            variant={!isGroup ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setIsGroup(false)}
                        >
                            <MessageSquare className="size-3.5" />
                            {t('Personal chat')}
                        </Button>
                        <Button
                            type="button"
                            variant={isGroup ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setIsGroup(true)}
                        >
                            <Users className="size-3.5" />
                            {t('Group chat')}
                        </Button>
                    </div>

                    {isGroup && (
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Checkbox
                                checked={mentionedByGateway}
                                onCheckedChange={(v) =>
                                    setMentionedByGateway(Boolean(v))
                                }
                            />
                            {t('Simulate WhatsApp @tag metadata from gateway')}
                        </label>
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
                            className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        />
                    </div>

                    {result && (
                        <div
                            className={cn(
                                'rounded-xl border p-3.5 text-sm',
                                result.matched
                                    ? 'border-(--ok)/30 bg-(--ok)/[0.06]'
                                    : 'bg-foreground/[0.03]',
                            )}
                        >
                            <div className="flex items-center gap-2 font-medium">
                                {result.matched ? (
                                    <>
                                        <CheckCircle2 className="size-4 text-(--ok)" />
                                        {t('Would open a ticket')}
                                    </>
                                ) : (
                                    <>
                                        <XCircle className="size-4 text-muted-foreground" />
                                        {t('Would not open a ticket')}
                                    </>
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {result.reason}
                            </p>
                            {result.matched && (
                                <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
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

                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={onClose}>
                            {t('Close')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={running || !text.trim()}
                        >
                            <FlaskConical />
                            {t('Run test')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
