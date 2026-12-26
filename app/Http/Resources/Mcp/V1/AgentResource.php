<?php

namespace App\Http\Resources\Mcp\V1;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A staff member who can be given chats. No e-mail address: the API never hands it out. @mixin User */
class AgentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'open_conversations' => (int) ($this->open_conversations ?? 0),
        ];
    }
}
