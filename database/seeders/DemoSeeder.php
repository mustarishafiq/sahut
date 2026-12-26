<?php

namespace Database\Seeders;

use App\Models\Conversation;
use App\Models\Device;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Sample numbers and chats for looking at the interface locally: php artisan db:seed --class=DemoSeeder.
 * The numbers are not linked to WhatsApp, so replies to them fail with the gateway's message.
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        $lines = [
            ['Coffee Sales', 'teal', '60123456701', 'open'],
            ['Customer Care', 'cobalt', '60123456702', 'open'],
            ['Wholesale Agents', 'saffron', null, 'not_linked'],
        ];

        $devices = collect($lines)->map(function ($l, $i) {
            $d = Device::create([
                'name' => $l[0], 'color' => $l[1], 'phone' => $l[2], 'status' => $l[3],
                'wa_name' => $l[2] ? 'Kedai '.$l[0] : null, 'webhook_secret' => Str::random(40),
                'linked_at' => $l[2] ? now()->subDays(3) : null,
            ]);
            $d->update(['session_id' => 'cc-demo-'.$d->id]);

            return $d;
        });

        $chats = [
            [0, 'Aisyah Rahman', '60198765401', 3, [
                [false, 'Assalamualaikum, kopi pracampuran ada stok lagi?', 52],
                [true, 'Waalaikumsalam. Ada, cik. Nak berapa kotak?', 48],
                [false, 'Nak 3 kotak, hantar ke Shah Alam boleh?', 9],
                [false, 'Berapa caj pos ya?', 8],
                [false, 'Boleh bayar COD?', 6],
            ]],
            [1, 'Hafiz Zulkifli', '60172233445', 1, [
                [false, 'Barang saya belum sampai lagi, order #10482', 30],
            ]],
            [0, 'Mei Ling', '60125566778', 0, [
                [false, 'Thank you, received already!', 180],
                [true, 'Terima kasih! Jangan lupa tinggalkan ulasan ya 😊', 175],
            ]],
            [1, 'Siti Nurhaliza', '60134455667', 2, [
                [false, 'Hi, nak tanya pasal langganan bulanan', 95],
                [false, 'Ada pakej untuk pejabat?', 94],
            ]],
            [0, 'Kumar Selvam', '60161122334', 0, [
                [false, 'Ok noted', 60 * 26],
            ]],
        ];

        foreach ($chats as [$line, $name, $phone, $unread, $messages]) {
            $c = Conversation::create([
                'device_id' => $devices[$line]->id, 'chat_jid' => $phone.'@s.whatsapp.net',
                'title' => $name, 'phone' => $phone, 'unread_count' => $unread,
            ]);
            foreach ($messages as [$mine, $text, $minutesAgo]) {
                $m = $c->messages()->create([
                    'wa_id' => Str::upper(Str::random(20)), 'from_me' => $mine,
                    'sender_name' => $mine ? null : $name, 'sender_phone' => $mine ? null : $phone,
                    'type' => 'text', 'body' => $text, 'status' => $mine ? 'sent' : 'received',
                    'sent_at' => now()->subMinutes($minutesAgo),
                ]);
            }
            $c->update(['last_message_at' => $m->sent_at, 'last_message_preview' => $m->preview(), 'last_message_from_me' => $m->from_me]);
        }
    }
}
