<?php

namespace App\Models;

use App\Enums\Role;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * A link that lets one person make an account. Used once, then deleted.
 *
 * @property int $id
 * @property string $email
 * @property Role $role
 * @property string $token_hash
 * @property int|null $invited_by
 * @property Carbon $expires_at
 */
class Invitation extends Model
{
    public const DAYS = 7;

    protected $fillable = ['email', 'role', 'token_hash', 'invited_by', 'expires_at'];

    protected $hidden = ['token_hash'];

    protected function casts(): array
    {
        return ['role' => Role::class, 'expires_at' => 'datetime'];
    }

    /** The invitation a link belongs to, unless it is unknown or too old. */
    public static function forToken(string $token, bool $lock = false): ?self
    {
        return self::where('token_hash', hash('sha256', $token))
            ->where('expires_at', '>', now())
            ->when($lock, fn ($q) => $q->lockForUpdate())
            ->first();
    }
}
