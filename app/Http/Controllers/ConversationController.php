<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\Requester;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ConversationController extends Controller
{
    /** Mark done / reopen, and assign to a staff member. */
    public function update(Request $request, Conversation $conversation): RedirectResponse
    {
        $conversation->update($request->validate([
            'status' => ['sometimes', 'in:open,done'],
            'assigned_user_id' => ['sometimes', 'nullable', 'exists:users,id'],
        ]));

        // Done with the chat means done with the ticket in it.
        if ($request->input('status') === 'done') {
            $conversation->openTicket?->resolve($request->user()->id);
        }

        return back();
    }

    /** The labels on a chat, as a whole set. */
    public function labels(Request $request, Conversation $conversation): RedirectResponse
    {
        $data = $request->validate([
            'label_ids' => ['present', 'array'],
            'label_ids.*' => ['integer', 'exists:labels,id'],
        ]);
        $conversation->labels()->sync($data['label_ids']);

        return back();
    }

    /** Who is asking: details kept by phone number or email address, so they follow the person to every line. */
    public function requester(Request $request, Conversation $conversation): RedirectResponse
    {
        $key = Requester::keyFor($conversation);
        abort_if($conversation->is_group || ! $key, 422, 'Group chats have no single requester.');

        $data = $request->validate([
            'name' => ['nullable', 'string', 'max:120'],
            'department' => ['nullable', 'string', 'max:120'],
            'role' => ['nullable', 'string', 'max:120'],
            'location' => ['nullable', 'string', 'max:120'],
            'note' => ['nullable', 'string', 'max:2000'],
        ]);

        Requester::updateOrCreate(
            $key,
            [...array_map(fn ($v) => is_string($v) ? (trim($v) ?: null) : $v, $data), 'updated_by' => $request->user()->id],
        );

        return back();
    }

    public function media(Message $message): StreamedResponse
    {
        abort_unless($message->hasStoredFile(), 404);

        return $message->fileResponse();
    }
}
