<?php

namespace App\Http\Requests\Mcp\V1;

use Illuminate\Foundation\Http\FormRequest;

class MessageFeedRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'after_id' => ['sometimes', 'integer', 'min:0'],
            'direction' => ['sometimes', 'in:incoming,outgoing,all'],
            'line_id' => ['sometimes', 'integer', 'exists:devices,id'],
            'include_groups' => ['sometimes', 'boolean'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
