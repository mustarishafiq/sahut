import { Clock3, Paperclip } from 'lucide-react';
import { openPicture } from '@/components/chat/lightbox';
import { dropReply, resendReply } from '@/components/chat/outbox';
import { clockTime, fileSize, hue, initials } from '@/lib/chat';
import { cn } from '@/lib/utils';
import type { Bubble } from '@/types/chat';
import { t } from '@/lib/i18n';

export type EmailItem = {
    m: Bubble;
    /** Its attachments, which are stored as messages of their own. */
    files: Bubble[];
    /** Set on the first email, and where the subject changes. */
    subject: string | null;
};

const bare = (subject: string) =>
    subject
        .replace(/^(\s*(re|fw|fwd)\s*:)+/i, '')
        .trim()
        .toLowerCase();

/** A mailbox's messages as whole emails: each with its attachments, and its subject where that is news. */
export function asEmails(messages: Bubble[]): EmailItem[] {
    const items: EmailItem[] = [];
    let current: string | null = null;

    for (const m of messages) {
        const last = items.at(-1);

        if (
            last &&
            m.email === null &&
            m.media &&
            m.id > 0 &&
            m.from_me === last.m.from_me &&
            m.at === last.m.at
        ) {
            last.files.push(m);
            continue;
        }

        const subject = m.email?.subject ?? null;
        const isNew = subject !== null && bare(subject) !== current;

        if (isNew) {
            current = bare(subject);
        }

        items.push({
            m,
            files: m.media ? [m] : [],
            subject: isNew ? subject : null,
        });
    }

    return items;
}

/** One email: who it is from and to, its text, and its attachments. */
export function EmailCard({
    item: { m, files, subject },
    pictures = false,
}: {
    item: EmailItem;
    /** Pictures open over the page, where the page has a lightbox. */
    pictures?: boolean;
}) {
    const { email } = m;
    const name = m.sender ?? email?.from ?? t('Unknown sender');

    return (
        <article className="py-1.5">
            {subject && (
                <h2 className="mt-1 mb-3 text-lg leading-snug font-semibold break-words">
                    {subject}
                </h2>
            )}
            <div
                className={cn(
                    'rounded-xl border',
                    m.from_me ? 'bg-bubble-out/45' : 'bg-card',
                    m.status === 'failed' && 'border-destructive/50',
                )}
            >
                <header className="flex items-start gap-3 px-4 pt-3.5">
                    <span
                        aria-hidden
                        data-who
                        style={{ '--who': hue(name) } as React.CSSProperties}
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-(--who-soft) text-xs font-semibold text-(--who-ink)"
                    >
                        {initials(name)}
                    </span>
                    <div className="min-w-0 flex-1 text-xs text-muted-foreground">
                        <p className="flex flex-wrap items-baseline gap-x-2 break-all">
                            <span className="text-sm font-semibold break-words text-foreground">
                                {name}
                            </span>
                            {email?.from && email.from !== name && (
                                <span>{email.from}</span>
                            )}
                        </p>
                        {email && email.to.length > 0 && (
                            <p className="mt-0.5 break-words">
                                {t('To')} {email.to.join(', ')}
                            </p>
                        )}
                        {email && email.cc.length > 0 && (
                            <p className="mt-0.5 break-words">
                                {t('Cc')} {email.cc.join(', ')}
                            </p>
                        )}
                    </div>
                    <span className="flex shrink-0 items-center gap-1 pt-0.5 text-xs text-muted-foreground tabular-nums">
                        {m.status === 'pending' && (
                            <Clock3
                                className="size-3"
                                aria-label={t('Sending')}
                            />
                        )}
                        <time dateTime={m.at}>{clockTime(m.at)}</time>
                    </span>
                </header>

                <div className="px-4 pt-3 pb-4 text-[0.9375rem] leading-relaxed">
                    {m.body && (
                        <p className="break-words whitespace-pre-wrap">
                            <Linkified text={m.body} />
                        </p>
                    )}
                    {files.length > 0 && (
                        <ul
                            aria-label={t('Attachments')}
                            className={cn(
                                'flex flex-wrap gap-2',
                                m.body && 'mt-4',
                            )}
                        >
                            {files.map((f) => (
                                <li key={f.id} className="max-w-full">
                                    <Attachment m={f} pictures={pictures} />
                                </li>
                            ))}
                        </ul>
                    )}
                    {email?.history && (
                        <details className="mt-3 text-sm">
                            <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                                {t('Earlier text')}
                            </summary>
                            <p className="mt-2 border-l-2 pl-3 break-words whitespace-pre-wrap text-muted-foreground">
                                {email.history}
                            </p>
                        </details>
                    )}
                </div>

                {m.status === 'failed' && (
                    <footer className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-destructive/25 px-4 py-2.5 text-xs">
                        <span className="min-w-0 flex-1 text-destructive">
                            {t('Not sent')}
                            {m.error && `: ${m.error}`}
                        </span>
                        {m.id < 0 && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => resendReply(-m.id)}
                                    className="font-medium text-primary hover:underline"
                                >
                                    {t('Send again')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => dropReply(-m.id)}
                                    className="font-medium text-muted-foreground hover:underline"
                                >
                                    {t('Remove')}
                                </button>
                            </>
                        )}
                    </footer>
                )}
            </div>
        </article>
    );
}

const chip =
    'flex max-w-72 items-center gap-2.5 rounded-lg border bg-foreground/[0.03] py-1.5 pr-3 pl-1.5 text-left text-sm';

function Attachment({ m, pictures }: { m: Bubble; pictures: boolean }) {
    const media = m.media!;
    const image = media.url && media.mime?.startsWith('image/');
    const inside = (
        <>
            {image ? (
                <img
                    src={media.url!}
                    alt=""
                    loading="lazy"
                    className="size-10 shrink-0 rounded-md object-cover"
                />
            ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-foreground/[0.06] text-muted-foreground">
                    <Paperclip className="size-4" />
                </span>
            )}
            <span className="min-w-0">
                <span className="block truncate font-medium">
                    {media.name ?? t('File')}
                </span>
                <span className="block text-2xs text-muted-foreground">
                    {media.url
                        ? fileSize(media.size)
                        : t('Could not be saved. Open it in the mailbox.')}
                </span>
            </span>
        </>
    );
    const live =
        'transition-colors hover:bg-foreground/[0.07] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

    if (!media.url) {
        return <div className={chip}>{inside}</div>;
    }

    if (image && pictures) {
        return (
            <button
                type="button"
                onClick={() => openPicture(m.id)}
                className={cn(chip, live, 'cursor-zoom-in')}
            >
                {inside}
            </button>
        );
    }

    return (
        <a
            href={media.url}
            target="_blank"
            rel="noreferrer"
            className={cn(chip, live)}
        >
            {inside}
        </a>
    );
}

/** Text with its web addresses as links. */
export function Linkified({ text }: { text: string }) {
    const parts = text.split(/(https?:\/\/[^\s]+)/g);

    return (
        <>
            {parts.map((part, i) =>
                /^https?:\/\//.test(part) ? (
                    <a
                        key={i}
                        href={part}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
                    >
                        {part}
                    </a>
                ) : (
                    part
                ),
            )}
        </>
    );
}
