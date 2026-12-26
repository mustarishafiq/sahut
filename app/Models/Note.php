<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Collection;

/** An internal note in a chat: only staff see it; it never goes to WhatsApp. */
class Note extends Model
{
    protected $fillable = ['conversation_id', 'user_id', 'body'];

    /** @return BelongsTo<Conversation, $this> */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsToMany<User, $this> */
    public function mentioned(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'note_mentions')->withPivot('seen_at');
    }

    /**
     * The staff a text @mentions by their full name ("@Nur Aisyah"), longest names first,
     * so "@Nur Aisyah" is not also read as "@Nur".
     *
     * @return Collection<int, User>
     */
    public static function mentionsIn(string $body): Collection
    {
        $found = collect();
        $rest = mb_strtolower($body);

        foreach (User::all(['id', 'name'])->sortByDesc(fn (User $u) => mb_strlen($u->name)) as $user) {
            $tag = '@'.mb_strtolower($user->name);
            if (str_contains($rest, $tag)) {
                $found->push($user);
                $rest = str_replace($tag, ' ', $rest);
            }
        }

        return $found;
    }

    public function toItem(?int $viewerId = null): array
    {
        return [
            'id' => $this->id,
            'body' => $this->body,
            'at' => $this->created_at->toIso8601String(),
            'author' => $this->user ? ['id' => $this->user->id, 'name' => $this->user->name] : null,
            'mine' => $viewerId !== null && $this->user_id === $viewerId,
        ];
    }
}
