<?php

namespace App\Support;

/**
 * The Malay, English and Manglish words that open a ticket by themselves,
 * and those that tell its type and how urgent it is.
 */
class TicketKeywords
{
    /** Words that show something needs doing, whatever it is about (Malay, Manglish, English). */
    public const GENERAL = [
        // Malay and Manglish
        'masalah', 'tolong', 'bantu', 'bantuan', 'minta tolong', 'mintak tolong', 'tlg',
        'tak boleh', 'takleh', 'xboleh', 'x boleh', 'tak dapat', 'xdapat', 'x dapat',
        'tukar', 'batal', 'cancel', 'segera', 'kecemasan', 'tiket',
        // English
        'problem', 'issue', 'help', 'support', 'change', 'exchange', 'urgent', 'asap', 'ticket',
    ];

    /**
     * Words that tell the ticket type, checked in this order: a complaint about an order is a complaint,
     * and money or a parcel says more than the word "order" beside it. Keys match Ticket::TYPES.
     *
     * @var array<string, list<string>>
     */
    public const BY_TYPE = [
        'complaint' => [
            'aduan', 'komplen', 'complain', 'complaint', 'kecewa', 'tak puas hati', 'tidak puas hati', 'teruk',
            'rosak', 'pecah', 'cacat', 'bocor', 'salah barang', 'salah item', 'salah saiz', 'barang salah',
            'tak sama', 'kurang barang', 'tak cukup barang', 'tertinggal', 'refund', 'pulangan', 'warranty', 'waranti',
            'broken', 'damaged', 'defective', 'faulty', 'wrong item', 'wrong size', 'missing item', 'not working',
            'tak berfungsi', 'disappointed', 'scam', 'tipu',
        ],
        'delivery' => [
            'penghantaran', 'bila hantar', 'belum hantar', 'tak hantar', 'bila sampai', 'tak sampai', 'belum sampai',
            'lambat sampai', 'tak terima', 'belum terima',
            'kurier', 'courier', 'tracking', 'track', 'no tracking', 'tracking number', 'parcel', 'bungkusan',
            'delivery', 'deliver', 'delivered', 'shipping', 'shipment', 'shipped', 'lalamove', 'j&t', 'poslaju',
            'pos laju', 'ninja van', 'dhl', 'pickup', 'self collect', 'ambil sendiri', 'alamat', 'address',
        ],
        'payment' => [
            'bayar', 'bayaran', 'dah bayar', 'sudah bayar', 'pembayaran', 'resit', 'receipt', 'invois', 'invoice',
            'payment', 'paid', 'transfer', 'bank in', 'duitnow', 'fpx', 'tng', 'deposit', 'ansuran', 'installment',
            'cod', 'kad kredit', 'credit card', 'baki', 'hutang', 'overcharged', 'charged twice',
        ],
        'order' => [
            'order', 'pesanan', 'pesan', 'tempah', 'tempahan', 'beli', 'nak beli', 'harga', 'price', 'quotation',
            'sebut harga', 'quote', 'stok', 'stock', 'ada lagi', 'borong', 'wholesale', 'purchase', 'buy',
        ],
    ];

    /**
     * Words that raise a ticket's priority above the rule's default.
     * Checked in order: urgent first, then high.
     *
     * @var array<string, list<string>>
     */
    public const BY_PRIORITY = [
        'urgent' => [
            'urgent', 'kecemasan', 'emergency', 'asap', 'sekarang juga', 'hari ini juga', 'right now',
            'scam', 'tipu', 'lapor polis', 'police report', 'tribunal', 'kpdn',
        ],
        'high' => [
            'segera', 'penting', 'important', 'refund', 'tak sampai', 'belum sampai', 'dah lama tunggu',
            'lama dah', 'berapa kali', 'still waiting', 'charged twice', 'kecewa', 'tak puas hati', 'esok', 'deadline',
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
