<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A reusable auto-ticket configuration that can be linked to one or more WhatsApp lines. */
class TicketRule extends Model
{
    protected $fillable = [
        'name',
        'enabled',
        'direct_enabled',
        'group_enabled',
        'keywords',
        'mention_aliases',
        'default_priority',
        'default_type',
        'auto_detect_type',
        'auto_detect_priority',
    ];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'direct_enabled' => 'boolean',
            'group_enabled' => 'boolean',
            'keywords' => 'array',
            'mention_aliases' => 'array',
            'auto_detect_type' => 'boolean',
            'auto_detect_priority' => 'boolean',
        ];
    }

    public function devices(): HasMany
    {
        return $this->hasMany(Device::class);
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(Ticket::class);
    }

    public function toItem(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'enabled' => $this->enabled,
            'direct_enabled' => $this->direct_enabled,
            'group_enabled' => $this->group_enabled,
            'keywords' => array_values($this->keywords ?? []),
            'mention_aliases' => array_values($this->mention_aliases ?? []),
            'default_priority' => $this->default_priority,
            'default_type' => $this->default_type,
            'auto_detect_type' => $this->auto_detect_type,
            'auto_detect_priority' => $this->auto_detect_priority,
            'device_ids' => $this->relationLoaded('devices') ? $this->devices->pluck('id')->values()->all() : [],
            'tickets_count' => $this->tickets_count ?? 0,
        ];
    }
}
