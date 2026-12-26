<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LineAlert extends Model
{
    protected $fillable = ['kind', 'message', 'channel', 'via_device_id', 'error'];

    public function via(): BelongsTo
    {
        return $this->belongsTo(Device::class, 'via_device_id');
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'message' => $this->message,
            'channel' => $this->channel,
            'via' => $this->via?->name,
            'error' => $this->error,
            'at' => $this->created_at->toIso8601String(),
        ];
    }
}
