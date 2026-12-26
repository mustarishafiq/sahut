<?php

namespace Database\Seeders;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Label;
use App\Models\Requester;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

/**
 * A made-up motorcycle shop to look around in: php artisan db:seed --class=DemoSeeder.
 * Nothing is linked to WhatsApp or a mailbox, so replies fail with the channel's own message.
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        // Accounts nobody can sign in to: they only fill the team.
        [$aina, $faris, $mei] = collect(['Aina Zulkifli' => 'aina', 'Faris Hakim' => 'faris', 'Mei Kwan' => 'mei'])
            ->map(fn (string $key, string $name) => User::firstOrCreate(['email' => $key.'@demo.invalid'], ['name' => $name, 'password' => Str::random(40)]))->values();

        $owner = User::where('role', 'owner')->oldest('id')->first() ?? $aina;

        [$sales, $workshop, $wholesale, $mail] = collect([
            ['Jualan', 'cobalt', '60123456701', 'open', Device::WHATSAPP],
            ['Bengkel', 'ember', '60123456702', 'open', Device::WHATSAPP],
            ['Borong', 'saffron', null, 'not_linked', Device::WHATSAPP],
            ['Emel', 'plum', null, 'open', Device::EMAIL],
        ])->map(function (array $l) {
            $d = Device::create([
                'channel' => $l[4], 'name' => $l[0], 'color' => $l[1], 'phone' => $l[2], 'status' => $l[3],
                'wa_name' => $l[2] ? 'Kedai Motor '.$l[0] : null, 'webhook_secret' => Str::random(40),
                'external_id' => $l[4] === Device::EMAIL ? 'hello@demo.invalid' : null,
                'linked_at' => $l[3] === 'open' ? now()->subDays(20) : null,
            ]);
            $d->update(['session_id' => 'cc-demo-'.$d->id]);

            return $d;
        });

        [$quote, $parts, $regular] = collect(['Sebut harga', 'Alat ganti', 'Pelanggan tetap'])
            ->map(fn (string $name) => Label::firstOrCreate(['name' => $name]));

        // Minutes ago; true = the shop's own message.
        $this->chat($workshop, 'Hafiz Rosli', '60172233445', [
            [false, 'Salam, nak tanya motor saya dah siap ke? Y15ZR, hantar Selasa lepas', 60 * 26],
            [true, 'Waalaikumsalam Hafiz. Tinggal tukar rantai je, petang esok siap', 60 * 25, $faris],
            [false, 'Ok terima kasih', 60 * 25 - 4],
            [false, 'Assalamualaikum, motor saya dah boleh ambil?', 41],
            [true, 'Dah boleh. Jumlah RM 280 termasuk servis minyak hitam. Datang sebelum pukul 7 ya', 33, $aina],
            [false, 'Boleh bayar guna QR?', 12],
            [false, 'Lagi satu, brek belakang bunyi sikit. Boleh tengok sekali?', 4],
        ], unread: 2, assignee: $aina, labels: [$regular], notes: [[$faris, 'Rantai dah tukar. Brek belakang belum tengok lagi, pad mungkin dah nipis', 30]],
            ticket: ['Brek belakang berbunyi', 'open', 'high', 3, 'complaint', $aina]);

        $this->chat($sales, 'Aisyah Rahman', '60198765401', [
            [false, 'Hi, helmet Arai saiz M ada stok?', 75],
            [true, 'Hai cik Aisyah. Ada, warna hitam dan putih', 70, $mei],
            [false, 'Yang putih berapa?', 17],
        ], unread: 1, labels: [$quote]);

        $this->chat($sales, 'Mei Ling', '60125566778', [
            [false, 'Thank you, helmet dah sampai!', 184],
            [true, 'Sama-sama! Kalau saiz tak ngam, boleh tukar dalam 7 hari 😊', 175, $mei],
        ], assignee: $mei);

        $this->chat($mail, 'Kumar Velu', null, [
            [false, "Selamat pagi,\n\nKami nak tempah servis untuk 6 buah motor penghantaran, setiap 3 bulan. Boleh beri sebut harga?\n\nTerima kasih,\nKumar Velu", 240],
        ], unread: 1, labels: [$quote], subject: 'Sebut harga servis 6 buah motor',
            ticket: ['Sebut harga servis 6 buah motor', 'open', 'normal', 200, 'order']);

        $this->chat($workshop, 'Group Bengkel Cawangan Shah Alam', null, [
            [false, 'Tayar 90/80-17 tinggal 2 biji je', 330],
            [true, 'Noted, esok sampai lagi 10', 322, $faris],
        ], group: true, labels: [$parts]);

        $this->chat($sales, 'Siti Nurhaliza', '60134455667', [
            [false, 'Boleh pos ke Kuching tak? Berapa caj?', 60 * 27],
            [true, 'Boleh cik Siti, RM 25 guna Pos Laju. 3 hingga 5 hari sampai', 60 * 26, $aina],
            [false, 'Ok nanti saya confirm', 60 * 25],
        ], assignee: $aina);

        $this->chat($workshop, 'Daniel Tan', '60161122334', [
            [false, 'Bateri motor lemah, start pagi susah', 60 * 50],
            [true, 'Boleh bawa datang, kami check percuma. Buka sampai 7 malam', 60 * 49, $faris],
            [false, 'Dah tukar, sekarang ok. Terima kasih!', 60 * 30],
        ], assignee: $faris, labels: [$parts], status: 'closed', ticket: ['Bateri lemah', 'resolved', 'normal', 60 * 49, 'other', $faris]);

        $this->chat($sales, 'Puan Rohani', '60193344556', [
            [false, 'Salam, tayar yang saya order minggu lepas belum sampai lagi', 130],
            [true, 'Waalaikumsalam puan. Saya semak dengan kurier sekarang', 121, $mei],
            [false, 'Baik, saya tunggu. Perlu pakai hujung minggu ni', 52],
        ], unread: 1, assignee: $mei, labels: [$regular], ticket: ['Tayar belum sampai', 'open', 'urgent', 120, 'delivery', $mei]);

        $this->chat($sales, 'Jason Wong', '60167788990', [
            [false, 'Saya dah bank in RM 1,240 untuk 2 rim', 60 * 5],
            [true, 'Terima kasih Jason. Boleh hantar resit?', 60 * 5 - 9, $aina],
        ], assignee: $aina, notes: [[$mei, "@{$owner->name} boleh semak akaun bank? Belum nampak RM 1,240 masuk", 25]],
            ticket: ['Resit bayaran 2 rim', 'waiting', 'normal', 60 * 5 - 9, 'payment', $aina]);

        // The last three hours, for the Live page.
        Artisan::call('demo:live', ['--backfill' => true]);

        // What the team knows about a few of them.
        Requester::updateOrCreate(['phone' => '60172233445'], ['name' => 'Hafiz Rosli', 'address' => 'Seksyen 7, Shah Alam', 'note' => 'Hantar motor hari Selasa. Suka bayar guna QR.', 'updated_by' => $aina->id]);
        Requester::updateOrCreate(['phone' => '60193344556'], ['name' => 'Puan Rohani', 'company' => 'Rohani Katering', 'address' => '12 Jalan Kristal, Shah Alam', 'updated_by' => $mei->id]);
        Requester::updateOrCreate(['email' => 'kumar.velu@example.invalid'], ['name' => 'Kumar Velu', 'company' => 'Velu Express', 'updated_by' => $aina->id]);

        // Two weeks of quieter chats, so the reports have a shape.
        foreach (range(1, 13) as $day) {
            foreach (range(0, 2 + ($day * 5) % 4) as $i) {
                $asked = now('Asia/Kuala_Lumpur')->subDays($day)->setTime(9 + ($i * 2 + $day) % 9, ($day * 13 + $i * 7) % 60);
                $minutes = (int) $asked->diffInMinutes(now(), true);
                $this->chat([$sales, $workshop][($day + $i) % 2], ['Azlan', 'Priya', 'Wei Jie', 'Nadia', 'Sofea', 'Ravi'][($day + $i) % 6].' '.['Omar', 'Nair', 'Lim', 'Hassan'][$i % 4], '6011'.str_pad((string) ($day * 100 + $i), 8, '0', STR_PAD_LEFT), [
                    [false, ['Buka hari Ahad tak?', 'Servis berapa ya?', 'Rantai Ex5 ada stok?'][$i % 3], $minutes],
                    [true, ['Ahad tutup. Isnin sampai Sabtu, 9 pagi hingga 7 malam', 'Servis biasa dari RM 60, siap dalam sejam', 'Ada, RM 45 sekali pasang'][$i % 3], max(1, $minutes - 4 - ($day * $i * 3) % 22), [$aina, $faris, $mei][$i % 3]],
                ], status: 'closed', ticket: ($day + $i) % 4 ? null : [
                    ['Tukar tarikh servis', 'Rantai salah saiz', 'Resit servis'][$i % 3], 'resolved', 'normal', max(1, $minutes - 5), ['order', 'complaint', 'payment', 'delivery'][$day % 4], [$aina, $faris, $mei][$i % 3],
                ]);
            }
        }
    }

    /**
     * @param  non-empty-list<array{0: bool, 1: string, 2: int, 3?: User}>  $messages
     * @param  list<Label>  $labels
     * @param  list<array{0: User, 1: string, 2: int}>  $notes
     * @param  array{0: string, 1: string, 2: string, 3: int, 4: string, 5?: User}|null  $ticket
     */
    private function chat(Device $line, string $name, ?string $phone, array $messages, int $unread = 0, ?User $assignee = null, array $labels = [], array $notes = [], ?array $ticket = null, string $status = 'open', bool $group = false, ?string $subject = null): void
    {
        $email = $subject ? Str::slug($name, '.').'@example.invalid' : null;
        $c = Conversation::create([
            'device_id' => $line->id, 'title' => $name, 'phone' => $phone, 'email' => $email, 'subject' => $subject,
            'chat_jid' => $group ? '1203630000'.$line->id.random_int(1000000, 9999999).'@g.us' : ($email ? 'mail-'.sha1($email.$subject) : $phone.'@s.whatsapp.net'),
            'is_group' => $group, 'status' => $status, 'unread_count' => $unread, 'assigned_user_id' => $assignee?->id,
        ]);
        $c->forceFill(['created_at' => now()->subMinutes($messages[0][2])])->save();
        $c->labels()->sync(array_map(fn (Label $l) => $l->id, $labels));

        if ($ticket) {
            $t = new Ticket(['conversation_id' => $c->id, 'subject' => $ticket[0], 'status' => $ticket[1], 'priority' => $ticket[2], 'type' => $ticket[4], 'opened_by' => ($ticket[5] ?? null)?->id,
                'resolved_at' => $ticket[1] === 'resolved' ? now()->subMinutes(min(array_column($messages, 2))) : null, 'resolved_by' => $ticket[1] === 'resolved' ? ($ticket[5] ?? null)?->id : null]);
            $t->forceFill(['created_at' => now()->subMinutes($ticket[3])])->save();
        }

        foreach ($messages as $message) {
            [$mine, $text, $ago] = $message;
            $newest = $c->messages()->create([
                'wa_id' => Str::upper(Str::random(20)), 'from_me' => $mine, 'user_id' => ($message[3] ?? null)?->id,
                'sender_name' => $mine ? null : ($group ? 'Abang Long' : $name), 'sender_phone' => $mine ? null : $phone,
                'type' => 'text', 'body' => $text, 'status' => $mine ? 'read' : 'received', 'sent_at' => now()->subMinutes($ago),
                'email' => $email ? ['from' => $email, 'to' => ['hello@demo.invalid'], 'cc' => [], 'subject' => $subject, 'history' => null] : null,
            ]);
        }
        $c->update(['last_message_at' => $newest->sent_at, 'last_message_preview' => $newest->preview(), 'last_message_from_me' => (bool) $newest->from_me]);

        foreach ($notes as [$author, $body, $ago]) {
            $note = $c->notes()->make(['user_id' => $author->id, 'body' => $body]);
            $note->forceFill(['created_at' => now()->subMinutes($ago)])->save();
            $note->mentioned()->attach(User::all()->filter(fn (User $u) => str_contains($body, '@'.$u->name))->modelKeys());
        }
    }
}
