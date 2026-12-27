<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Str;

/**
 * The made-up shop's customers and team, talking. Writes only to the lines DemoSeeder made (session cc-demo-…)
 * and sends nothing anywhere. Behind `php artisan demo:live` and the public demo.
 */
class DemoShop
{
    private const ASKED = ['Salam, kedai buka sampai pukul berapa?', 'Tayar 110/70-17 ada stok?', 'Servis Vario berapa ya?', 'Motor saya dah siap?', 'Boleh pos ke Johor?', 'Harga rim sport RS150?', 'Nak booking servis esok pagi boleh?', 'Bayar guna QR boleh?'];

    private const ANSWERED = ['Buka sampai 7 malam ya', 'Ada, RM 185 siap pasang', 'Servis biasa dari RM 60', 'Dah siap, boleh datang ambil', 'Boleh, sampai dalam 3 hari', 'Boleh, saya tempahkan untuk pukul 10', 'Boleh, saya hantar QR sekarang'];

    private const NAMES = ['Azlan Omar', 'Priya Nair', 'Wei Jie Lim', 'Nadia Hassan', 'Ravi Kumar', 'Sofea Lim', 'Zul Ariffin', 'Chong Mei', 'Haziq Idris', 'Farah Aziz', 'Suresh Pillai', 'Lina Wong'];

    /** What a customer says to a visitor who answered them. */
    private const REPLIED = ['Ok, terima kasih!', 'Baik, nanti saya datang', 'Ok noted. Terima kasih bos 👍', 'Boleh, saya tunggu ya'];

    /** @return Collection<int, Device> */
    public function lines(): Collection
    {
        return Device::where('session_id', 'like', 'cc-demo-%')->where('channel', Device::WHATSAPP)->whereNotNull('linked_at')->get();
    }

    /** @return Collection<int, User> */
    public function team(): Collection
    {
        return User::whereIn('email', ['aina@demo.invalid', 'faris@demo.invalid', 'mei@demo.invalid'])->get();
    }

    /**
     * One thing happens: a customer writes, or somebody answers one.
     *
     * @param  User|null  $visitor  customers they answered write back, and the team leaves their chats to them
     * @param  bool  $lively  false: only answers to the visitor
     * @return string|null what happened
     */
    public function step(?User $visitor = null, bool $lively = true): ?string
    {
        $lines = $this->lines();
        $team = $this->team();
        if ($lines->isEmpty() || $team->isEmpty()) {
            return null;
        }

        if ($visitor && $answered = $this->answeredBy($visitor)) {
            $this->say($answered, false, text: self::REPLIED[array_rand(self::REPLIED)]);

            return "{$answered->title} wrote back";
        }
        if (! $lively) {
            return null;
        }

        $waiting = Conversation::whereIn('device_id', $lines->modelKeys())->where('phone', 'like', '6010000%')
            ->when($visitor, fn ($q) => $q->where(fn ($q) => $q->whereNull('assigned_user_id')->orWhere('assigned_user_id', '!=', $visitor->id)))
            ->where('status', 'open')->where('last_message_from_me', false)->oldest('last_message_at')->first();

        // Answer about as often as they ask, so a few are always waiting.
        if ($waiting && random_int(0, 9) < 5) {
            $this->say($waiting, true, $team->random());

            return "Answered {$waiting->title}";
        }
        $name = self::NAMES[array_rand(self::NAMES)];
        $this->say($this->chat($lines->random(), $name), false);

        return "$name asked";
    }

    /** A chat where the visitor had the last word a few seconds ago. */
    private function answeredBy(User $visitor): ?Conversation
    {
        return Conversation::where('is_group', false)->whereNotNull('phone')->where('last_message_from_me', true)
            ->whereBetween('last_message_at', [now()->subMinutes(10), now()->subSeconds(5)])
            ->oldest('last_message_at')->get()
            ->first(fn (Conversation $c) => $c->messages()->latest('sent_at')->latest('id')->value('user_id') === $visitor->id);
    }

    public function backfill(): void
    {
        $lines = $this->lines();
        $team = $this->team();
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

    private function say(Conversation $chat, bool $mine, ?User $by = null, int $ago = 0, ?string $text = null): void
    {
        $lines = $mine ? self::ANSWERED : self::ASKED;
        $message = $chat->messages()->create([
            'wa_id' => Str::upper(Str::random(20)), 'from_me' => $mine, 'user_id' => $by?->id,
            'sender_name' => $mine ? null : $chat->title, 'sender_phone' => $mine ? null : $chat->phone,
            'type' => 'text', 'body' => $text ?? $lines[array_rand($lines)], 'status' => $mine ? 'read' : 'received', 'sent_at' => now()->subMinutes($ago),
        ]);
        $chat->update([
            'status' => 'open', 'unread_count' => $mine ? 0 : $chat->unread_count + 1, 'assigned_user_id' => $by->id ?? $chat->assigned_user_id,
            'last_message_at' => $message->sent_at, 'last_message_preview' => $message->preview(), 'last_message_from_me' => $mine,
        ]);
    }
}
