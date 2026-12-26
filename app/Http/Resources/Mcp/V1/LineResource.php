<?php

namespace App\Http\Resources\Mcp\V1;

use App\Models\Device;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Device */
class LineResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'channel' => $this->channel,
            'phone' => $this->phone,
            'whatsapp_name' => $this->wa_name,
            'status' => $this->status,
            'online' => $this->status === 'open',
            'offline_since' => $this->offline_since?->toIso8601String(),
            'linked_at' => $this->linked_at?->toIso8601String(),
        ];
    }
}
