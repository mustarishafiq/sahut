<?php

namespace App\Http\Resources\Mcp\V1;

use App\Models\LineAlert;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin LineAlert */
class AlertResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'message' => $this->message,
            'sent_through' => $this->channel,
            'sent_from_line' => $this->via?->name,
            'error' => $this->error,
            'at' => $this->created_at->toIso8601String(),
        ];
    }
}
