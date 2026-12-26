<?php

namespace App\Http\Requests\Mcp\V1;

use Illuminate\Foundation\Http\FormRequest;

class ListConversationsRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'status' => ['sometimes', 'in:open,done,all'],
            'line_id' => ['sometimes', 'integer', 'exists:devices,id'],
            'handled_by_id' => ['sometimes', 'integer', 'exists:users,id'],
            'unread_only' => ['sometimes', 'boolean'],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'sort_by' => ['sometimes', 'in:last_message_at,unread,created_at'],
            'sort_order' => ['sometimes', 'in:asc,desc'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:200'],
        ];
    }
}
