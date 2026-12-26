<?php

namespace App\Support;

/**
 * Default Malay, English and Manglish keywords for auto-creating helpdesk tickets,
 * plus domain & urgency mappings used for automatic type and priority detection.
 */
class TicketKeywords
{
    /** General issue/help trigger keywords (Malay, Manglish, English). */
    public const GENERAL = [
        // Malay & Manglish
        'isu', 'masalah', 'tolong', 'bantu', 'bantuan', 'minta tolong', 'mintak tolong', 'tlg',
        'rosak', 'tak boleh', 'takleh', 'xboleh', 'x boleh', 'tak dapat', 'xdapat', 'x dapat',
        'tak jalan', 'tak berfungsi', 'tak keluar', 'tak detect', 'tak connect', 'tak masuk',
        'tak lepas', 'gagal', 'sangkut', 'lembap', 'putus', 'hilang', 'terpadam', 'pecah',
        'terbakar', 'berasap', 'check kan', 'cek kan', 'tengokkan', 'baiki', 'betulkan',
        'aduan', 'lapor', 'tiket', 'kecemasan', 'segera', 'kritikal', 'penting',
        // English
        'issue', 'problem', 'error', 'bug', 'crash', 'crashed', 'down', 'offline',
        'failed', 'failure', 'broken', 'not working', "can't", 'cannot', 'unable',
        'stuck', 'freeze', 'frozen', 'hang', 'hanging', 'slow', 'lag',
        'blank', 'black screen', 'blue screen', 'bsod', 'timeout', 'timed out',
        'denied', 'blocked', 'locked', 'expired', 'missing', 'corrupt', 'corrupted',
        'glitch', 'troubleshoot', 'help', 'please', 'pls', 'plz', 'support',
        'assist', 'assistance', 'fix', 'repair', 'report', 'ticket',
        'urgent', 'asap', 'emergency', 'critical', 'outage', 'malfunction', 'faulty',
    ];

    /**
     * Keywords that identify a ticket type (checked in specificity order).
     * Keys match Ticket::TYPES.
     *
     * @var array<string, list<string>>
     */
    public const BY_TYPE = [
        'printer' => [
            'printer', 'print', 'toner', 'ink', 'dakwat', 'paper jam', 'kertas sangkut',
            'scanner', 'scan', 'photostat', 'fotostat', 'copier', 'mesin cetak',
        ],
        'network' => [
            'wifi', 'wi-fi', 'internet', 'network', 'rangkaian', 'vpn', 'lan', 'ethernet',
            'router', 'switch', 'unifi', 'hotspot', 'line putus', 'no internet',
            'tiada internet', 'takde internet', 'server down', 'dns', 'network down', 'internet down',
        ],
        'access' => [
            'password', 'kata laluan', 'login', 'log masuk', 'sign in', 'akaun', 'account',
            'reset password', 'lupa password', 'forgot password', 'access', 'akses',
            'permission', 'kebenaran', 'otp', '2fa', 'mfa', 'locked out', 'terkunci',
            'email', 'emel', 'outlook', 'license', 'lesen', 'unauthorized',
        ],
        'hardware' => [
            'laptop', 'pc', 'komputer', 'computer', 'monitor', 'screen', 'skrin',
            'keyboard', 'mouse', 'tetikus', 'charger', 'bateri', 'battery', 'usb',
            'hdmi', 'cable', 'kabel', 'projector', 'projektor', 'webcam', 'microphone',
            'speaker', 'headset', 'cctv', 'thumbprint', 'biometric', 'fingerprint',
            'power supply', 'motherboard', 'ram', 'ssd', 'hard disk', 'hdd',
            'tak boleh on', 'tak hidup',
        ],
        'software' => [
            'software', 'app', 'aplikasi', 'system', 'sistem', 'website', 'portal',
            'erp', 'crm', 'pos', 'sql', 'database', 'excel', 'word', 'pdf',
            'windows', 'macos', 'install', 'antivirus', 'zoom', 'teams',
            'browser', 'chrome', 'sync', 'backup',
        ],
    ];

    /**
     * Keywords that escalate ticket priority above the rule's default.
     * Checked in order: urgent first, then high.
     *
     * @var array<string, list<string>>
     */
    public const BY_PRIORITY = [
        'urgent' => [
            'urgent', 'kecemasan', 'emergency', 'critical', 'kritikal',
            'server down', 'system down', 'sistem down', 'network down', 'internet down',
            'production down', 'outage', 'asap', 'terbakar', 'berasap',
            'satu office', 'one office', 'semua tak boleh', 'tak boleh on',
        ],
        'high' => [
            'segera', 'penting', 'important', 'boss', 'bos', 'ceo', 'director',
            'client', 'meeting', 'presentation', 'deadline', 'blocked',
            'crash', 'crashed', 'blue screen', 'bsod', 'locked out', 'down',
            'tak boleh kerja', 'cannot work',
        ],
    ];

    /**
     * Full pre-populated list of default trigger keywords (deduplicated, preserving order).
     *
     * @return list<string>
     */
    public static function defaults(): array
    {
        $all = self::GENERAL;
        foreach (self::BY_TYPE as $words) {
            $all = [...$all, ...$words];
        }

        return array_values(array_unique($all));
    }

    /**
     * Normalize a user-supplied keyword or alias list: trim, lowercase, drop blanks & duplicates.
     *
     * @param  list<string>  $items
     * @return list<string>
     */
    public static function normalize(array $items, bool $stripAt = false): array
    {
        $clean = [];
        foreach ($items as $item) {
            $word = mb_strtolower(trim((string) $item));
            if ($stripAt) {
                $word = ltrim($word, '@');
            }
            $word = trim((string) preg_replace('/\s+/', ' ', $word));
            if ($word !== '') {
                $clean[] = $word;
            }
        }

        return array_values(array_unique($clean));
    }
}
