<?php

namespace App\Http\Resources\Mcp\V1;

use App\Models\Message;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Message */
class MessageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'from_us' => $this->from_me,
            'sender' => $this->from_me ? $this->senderLabel() : $this->sender_name,
            'sender_phone' => $this->from_me ? null : $this->sender_phone,
            'written_via' => $this->from_me ? ($this->via ?? 'app') : null,
            'type' => $this->type,
            'text' => $this->body,
            'quoted' => $this->quoted_text,
            'attachment' => $this->media_mime ? [
                'name' => $this->media_name, 'mime' => $this->media_mime, 'size' => $this->media_size,
                // Where to download the file; null when it was never stored (too large, or the gateway could not fetch it).
                'download' => $this->media_path ? "/api/mcp/v1/messages/{$this->id}/media" : null,
            ] : null,
            'status' => $this->status,
            'sent_at' => $this->sent_at->toIso8601String(),
        ];
    }
}
