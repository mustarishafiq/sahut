<?php

namespace App\Services\Email;

use DirectoryTree\ImapEngine\Address;
use DirectoryTree\ImapEngine\FileMessage;
use Illuminate\Support\Str;

/** Turns a raw email into plain text, addresses and files. HTML is never kept, so nothing in an email can run here. */
class EmailParser
{
    /** The part of a message that fits its database column. */
    private const MAX_TEXT = 60000;

    /** Small pictures inside the text are signature logos and tracking dots, not something someone sent. */
    private const LOGO_BYTES = 20480;

    public function parse(string $raw): array
    {
        $mail = new FileMessage($raw);
        $header = fn (string $name): string => trim((string) $mail->header($name)?->getRawValue());

        $id = self::ids($header('Message-ID'))[0] ?? 'none-'.sha1($raw);
        $refs = array_values(array_unique([...self::ids($header('In-Reply-To')), ...array_reverse(self::ids($header('References')))]));
        $subject = trim((string) $mail->subject());

        $text = (string) $mail->text();
        if (trim($text) === '') {
            $text = self::htmlToText((string) $mail->html());
        }
        $text = self::clean($text);
        $forwarded = (bool) preg_match('/^\s*(fwd?|fw)\s*:/i', $subject);
        [$body, $history] = $refs !== [] && ! $forwarded ? self::split($text) : [$text, null];

        $files = [];
        foreach ($mail->attachments() as $a) {
            $bytes = $a->contents();
            $mime = strtolower($a->contentType()) ?: 'application/octet-stream';
            if ($bytes === '' || ($a->contentId() && $a->contentDisposition() !== 'attachment' && str_starts_with($mime, 'image/') && strlen($bytes) < self::LOGO_BYTES)) {
                continue;
            }
            $ext = preg_replace('/[^a-z0-9]/i', '', (string) $a->extension()) ?: 'bin';
            $files[] = ['name' => mb_substr($a->filename() ?: "Attachment.{$ext}", 0, 250), 'mime' => mb_substr($mime, 0, 120), 'ext' => mb_substr($ext, 0, 10), 'bytes' => $bytes];
        }

        $auto = strtolower($header('Auto-Submitted'));

        return [
            'id' => $id,
            'references' => $refs,
            'from' => self::address($mail->from()),
            'reply_to' => self::address($mail->replyTo()),
            'to' => self::addresses($mail->to()),
            'cc' => self::addresses($mail->cc()),
            'subject' => mb_substr($subject, 0, 250) ?: null,
            'text' => mb_strcut($body, 0, self::MAX_TEXT),
            'history' => $history === null ? null : mb_strcut($history, 0, self::MAX_TEXT),
            'date' => rescue(fn () => $mail->date(), report: false),
            'automatic' => ($auto !== '' && $auto !== 'no')
                || preg_match('/bulk|list|junk|auto_reply/i', $header('Precedence')) === 1
                || $header('List-Id') !== '' || $header('List-Unsubscribe') !== ''
                || $header('X-Autoreply') !== '' || $header('X-Auto-Response-Suppress') === 'All' && $auto !== 'no' && $refs === []
                || preg_match('/^(mailer-daemon|postmaster)@/i', (string) $mail->from()?->email()) === 1,
            'files' => $files,
        ];
    }

    /** An email id as kept in messages.wa_id; very long ones are hashed to fit. */
    public static function key(string $id): string
    {
        return strlen($id) > 180 ? 'sha1-'.sha1($id) : $id;
    }

    /** @return list<string> ids without their angle brackets */
    private static function ids(string $value): array
    {
        preg_match_all('/<([^<>\s]+)>/', (string) preg_replace('/\r?\n\s+/', ' ', $value), $m);

        return $m[1] ?: (trim($value) !== '' && ! str_contains(trim($value), ' ') ? [trim($value, "<> \t\r\n")] : []);
    }

    private static function address(?Address $a): ?array
    {
        $email = strtolower(trim((string) $a?->email()));

        return filter_var($email, FILTER_VALIDATE_EMAIL) && strlen($email) <= 190
            ? ['email' => $email, 'name' => mb_substr(trim((string) $a->name()), 0, 190) ?: null]
            : null;
    }

    /** @return list<string> */
    private static function addresses(array $list): array
    {
        return array_values(array_unique(array_filter(array_map(fn ($a) => self::address($a)['email'] ?? null, $list))));
    }

    /**
     * What the person wrote now, apart from the earlier emails quoted under it. The earlier text is kept too,
     * so nothing is lost when an email app marks it in an unusual way.
     *
     * @return array{0: string, 1: ?string}
     */
    public static function split(string $text): array
    {
        $marks = [
            '/^[ \t]*-{2,}[ \t]*(original message|mesej asal|original appointment)[ \t]*-{2,}/mi',
            '/^[ \t]*(on|pada)\b[^\n]{4,250}(?:\n[^\n]{0,200}){0,2}\b(wrote|menulis)[ \t]*:[ \t]*$/mi',
            '/^[ \t]*_{20,}[ \t]*\n+[ \t]*\*?(from|daripada|dari):/mi',
            '/^[ \t]*\*?(from|daripada|dari):\*?[^\n]+\n[ \t]*\*?(sent|date|dihantar|tarikh):/mi',
            '/^>[^\n]*(?:\n(?:>[^\n]*|[ \t]*))*\z/m',
        ];
        $at = null;
        foreach ($marks as $mark) {
            if (preg_match($mark, $text, $m, PREG_OFFSET_CAPTURE)) {
                $at = min($at ?? PHP_INT_MAX, $m[0][1]);
            }
        }
        $new = $at === null ? '' : trim(substr($text, 0, $at));

        // Nothing above the quote: the answer is written between the quoted lines, so show it all.
        return $new === '' ? [$text, null] : [$new, trim(substr($text, $at))];
    }

    public static function htmlToText(string $html): string
    {
        $html = (string) preg_replace('/<(script|style|head|title)\b[^>]*>.*?<\/\1\s*>/is', '', $html);
        $html = (string) preg_replace('/\s+/u', ' ', $html);
        $html = (string) preg_replace_callback('/<a\b[^>]*href=["\']?(https?:[^"\'\s>]+)[^>]*>(.*?)<\/a>/is', function (array $m) {
            $label = trim(strip_tags($m[2]));

            return $label === '' || Str::contains($m[1], $label) ? $m[1] : "{$label} ({$m[1]})";
        }, $html);
        // Outlook makes every line a paragraph of its own, without space between them.
        $html = (string) preg_replace('/<p\b[^>]*\bMso[^>]*>(.*?)<\/p\s*>/is', "$1\n", $html);
        $html = (string) preg_replace([
            '/<br\b[^>]*>/i',
            '/<li\b[^>]*>/i',
            '/<\/?(p|h[1-6]|ul|ol|table|blockquote)\b[^>]*>/i',
            '/<\/(div|tr)\s*>/i',
            '/<\/t[dh]\s*>/i',
        ], ["\n", "\n• ", "\n\n", "\n", ' '], $html);
        $html = (string) preg_replace('/ *\n */', "\n", strip_tags($html));

        return html_entity_decode($html, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }

    private static function clean(string $text): string
    {
        $text = mb_scrub(str_replace(["\r\n", "\r", "\u{00A0}", "\u{200B}", "\0"], ["\n", "\n", ' ', '', ''], $text));
        $text = (string) preg_replace('/[ \t]+$/m', '', $text);

        return trim((string) preg_replace('/\n{3,}/', "\n\n", $text));
    }
}
