<?php

namespace App\Models;

use App\Enums\Role;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Sanctum\HasApiTokens;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property Role $role
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $locale
 * @property string|null $photo_path
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token', 'photo_path'])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'role' => Role::class,
            'two_factor_confirmed_at' => 'datetime',
        ];
    }

    /** Least access unless something says otherwise. */
    protected $attributes = ['role' => 'agent'];

    /** Owners and admins look after lines, settings and people. */
    public function isManager(): bool
    {
        return $this->role !== Role::Agent;
    }

    /** An owner looks after everyone; an admin only after agents. */
    public function manages(Role $role): bool
    {
        return $this->role === Role::Owner || ($this->role === Role::Admin && $role === Role::Agent);
    }

    public function isLastOwner(): bool
    {
        return $this->role === Role::Owner && self::where('role', Role::Owner)->count() === 1;
    }

    /** Remove the account and every way to sign in with it. Their messages, notes and tickets stay. */
    public function removeAccount(): void
    {
        DB::transaction(function () {
            $this->tokens()->delete();
            DB::table('sessions')->where('user_id', $this->id)->delete();
            $this->delete();
        });

        if ($this->photo_path) {
            Storage::disk('local')->delete($this->photo_path);
        }
    }

    /** Where the team sees the picture; a new picture has a new address. */
    public function photoUrl(): ?string
    {
        return $this->photo_path
            ? route('staff.photo', ['user' => $this->id, 'v' => substr(md5($this->photo_path), 0, 8)], false)
            : null;
    }

    /** @return HasMany<Conversation, $this> */
    public function assignedConversations(): HasMany
    {
        return $this->hasMany(Conversation::class, 'assigned_user_id');
    }
}
