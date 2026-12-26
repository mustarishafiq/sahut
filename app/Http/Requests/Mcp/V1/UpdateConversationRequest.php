<?php

namespace App\Http\Requests\Mcp\V1;

use Illuminate\Foundation\Http\FormRequest;

class UpdateConversationRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'status' => ['sometimes', 'in:open,done'],
            'handled_by_id' => ['sometimes', 'nullable', 'integer', 'exists:users,id'],
        ];
    }

    public function after(): array
    {
        return [function ($validator) {
            if (! $this->hasAny(['status', 'handled_by_id'])) {
                $validator->errors()->add('status', 'Send status or handled_by_id.');
            }
        }];
    }
}
