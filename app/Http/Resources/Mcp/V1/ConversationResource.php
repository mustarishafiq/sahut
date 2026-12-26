<?php

namespace App\Http\Resources\Mcp\V1;

use App\Models\Conversation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One chat. Who handles it is given by name (handled_by): the AI gateway drops rows carrying user-id fields.
 *
 * @mixin Conversation
 */
class ConversationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->displayName(),
            'channel' => $this->device?->channel,
            'subject' => $this->subject,
            'phone' => $this->phone,
            'is_group' => $this->is_group,
            'group_id' => $this->is_group ? $this->chat_jid : null,
            'line' => $this->device ? ['id' => $this->device->id, 'name' => $this->device->name] : null,
            'status' => $this->status,
            'unread' => $this->unread_count,
            'waiting_reply' => $this->status === 'open' && $this->last_message_at !== null && ! $this->last_message_from_me,
            'handled_by' => $this->assignee?->name,
            'last_message' => $this->last_message_preview,
            'last_message_from_us' => $this->last_message_from_me,
            'last_message_at' => $this->last_message_at?->toIso8601String(),
        ];
    }
}
