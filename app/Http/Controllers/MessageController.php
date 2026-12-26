<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Services\GatewayException;
use App\Services\ReplySender;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;

/** A staff reply from the Inbox. */
class MessageController extends Controller
{
    /** The Inbox sends replies in the background and asks for JSON; anything else gets the page back. */
    public function store(Request $request, Conversation $conversation, ReplySender $sender): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'text' => ['nullable', 'string', $conversation->device->isEmail() ? 'max:20000' : 'max:4096'],
            'file' => ['nullable', 'file', 'max:16384'],
            'quote_id' => ['nullable', 'integer'],
            'voice' => ['nullable', 'boolean'],
        ]);
        // Only a message of this same chat can be quoted.
        $quote = isset($data['quote_id']) ? $conversation->messages()->whereKey($data['quote_id'])->whereNotNull('wa_key')->first() : null;
        $text = trim((string) ($data['text'] ?? ''));
        /** @var UploadedFile|null $file */
        $file = $request->file('file');
        if ($text === '' && ! $file) {
            throw ValidationException::withMessages(['text' => __('Write a message or choose a file.')]);
        }

        try {
            $message = $sender->send($conversation, $request->user(), $text, $file, quote: $quote, voice: (bool) ($data['voice'] ?? false));
        } catch (GatewayException $e) {
            throw ValidationException::withMessages(['text' => $e->getMessage()]);
        }

        return $request->wantsJson() ? response()->json(['id' => $message->id], 201) : back();
    }
}
