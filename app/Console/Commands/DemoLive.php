<?php

namespace App\Console\Commands;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Keeps the made-up shop busy, so the Live page has something to show. Writes only to the lines
 * DemoSeeder made (session cc-demo-…) and sends nothing anywhere.
 */
class DemoLive extends Command
{
    protected $signature = 'demo:live {--minutes=30 : Stop after this long} {--pause=6 : Seconds between messages} {--backfill : Only write the last three hours, then stop}';

    protected $description = 'Make the demo shop\'s customers write and its team reply, for the Live page';

    private const ASKED = ['Salam, kedai buka sampai pukul berapa?', 'Tayar 110/70-17 ada stok?', 'Servis Vario berapa ya?', 'Motor saya dah siap?', 'Boleh pos ke Johor?', 'Harga rim sport RS150?', 'Nak booking servis esok pagi boleh?', 'Bayar guna QR boleh?'];

    private const ANSWERED = ['Buka sampai 7 malam ya', 'Ada, RM 185 siap pasang', 'Servis biasa dari RM 60', 'Dah siap, boleh datang ambil', 'Boleh, sampai dalam 3 hari', 'Boleh, saya tempahkan untuk pukul 10', 'Boleh, saya hantar QR sekarang'];

    private const NAMES = ['Azlan Omar', 'Priya Nair', 'Wei Jie Lim', 'Nadia Hassan', 'Ravi Kumar', 'Sofea Lim', 'Zul Ariffin', 'Chong Mei', 'Haziq Idris', 'Farah Aziz', 'Suresh Pillai', 'Lina Wong'];

    public function handle(): int
    {
        $lines = Device::where('session_id', 'like', 'cc-demo-%')->where('channel', Device::WHATSAPP)->whereNotNull('linked_at')->get();
        $team = User::where('email', 'like', '%@demo.invalid')->get();

        if ($lines->isEmpty() || $team->isEmpty()) {
            $this->error('There is no demo shop here. Run: php artisan db:seed --class=DemoSeeder');

            return self::FAILURE;
        }

        if ($this->option('backfill')) {
            $this->backfill($lines, $team);

            return self::SUCCESS;
        }

        $until = now()->addMinutes((int) $this->option('minutes'));
        while (now()->lt($until)) {
            $waiting = Conversation::whereIn('device_id', $lines->modelKeys())->where('phone', 'like', '6010000%')
                ->where('status', 'open')->where('last_message_from_me', false)->oldest('last_message_at')->first();

            // Answer about as often as they ask, so a few are always waiting.
            if ($waiting && random_int(0, 9) < 5) {
                $this->say($waiting, true, $team->random());
                $this->line("Answered {$waiting->title}");
            } else {
                $name = self::NAMES[array_rand(self::NAMES)];
                $this->say($this->chat($lines->random(), $name), false);
                $this->line("$name asked");
            }
            sleep(max(1, (int) $this->option('pause')));
        }

        return self::SUCCESS;
    }

    /**
     * @param  Collection<int, Device>  $lines
     * @param  Collection<int, User>  $team
     */
    private function backfill(Collection $lines, Collection $team): void
    {
        foreach (range(0, 23) as $i) {
            $asked = 176 - $i * 7 - ($i * 5) % 4;
            $took = [3, 6, 2, 11, 5, 19, 4, 8][$i % 8];
            $chat = $this->chat($lines[$i % 3 === 0 ? 1 : 0], self::NAMES[$i % count(self::NAMES)]);
            $this->say($chat, false, ago: $asked);
            $this->say($chat, true, $team[$i % $team->count()], max(1, $asked - $took));
        }
    }

    private function chat(Device $line, string $name): Conversation
    {
        $phone = '6010000'.str_pad((string) (array_search($name, self::NAMES, true) + 1), 4, '0', STR_PAD_LEFT);

        return Conversation::firstOrCreate(
            ['device_id' => $line->id, 'chat_jid' => $phone.'@s.whatsapp.net'],
            ['title' => $name, 'phone' => $phone, 'is_group' => false, 'status' => 'open', 'unread_count' => 0],
        );
    }

    private function say(Conversation $chat, bool $mine, ?User $by = null, int $ago = 0): void
    {
        $text = $mine ? self::ANSWERED : self::ASKED;
        $message = $chat->messages()->create([
            'wa_id' => Str::upper(Str::random(20)), 'from_me' => $mine, 'user_id' => $by?->id,
            'sender_name' => $mine ? null : $chat->title, 'sender_phone' => $mine ? null : $chat->phone,
            'type' => 'text', 'body' => $text[array_rand($text)], 'status' => $mine ? 'read' : 'received', 'sent_at' => now()->subMinutes($ago),
        ]);
        $chat->update([
            'status' => 'open', 'unread_count' => $mine ? 0 : $chat->unread_count + 1, 'assigned_user_id' => $by->id ?? $chat->assigned_user_id,
            'last_message_at' => $message->sent_at, 'last_message_preview' => $message->preview(), 'last_message_from_me' => $mine,
        ]);
    }
}
