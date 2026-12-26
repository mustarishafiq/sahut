<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/** A label staff put on chats, such as "Order" or "Complaint". */
class Label extends Model
{
    protected $fillable = ['name'];

    public function conversations(): BelongsToMany
    {
        return $this->belongsToMany(Conversation::class);
    }

    /** The label with this name whatever its case, made if there is none. */
    public static function named(string $name): self
    {
        $name = trim(preg_replace('/\s+/', ' ', $name));

        return static::whereRaw('lower(name) = ?', [mb_strtolower($name)])->first() ?? static::create(['name' => $name]);
    }

    public function toChip(): array
    {
        return ['id' => $this->id, 'name' => $this->name];
    }
}
