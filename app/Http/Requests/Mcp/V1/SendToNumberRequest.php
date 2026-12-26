<?php

namespace App\Http\Requests\Mcp\V1;

use Illuminate\Foundation\Http\FormRequest;

class SendToNumberRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'to' => ['required', 'string', 'max:64'],
            'text' => ['required', 'string', 'max:4096'],
        ];
    }
}
