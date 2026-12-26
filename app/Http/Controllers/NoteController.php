<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Note;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Internal notes in a chat: staff only, never sent to WhatsApp. */
class NoteController extends Controller
{
    public function store(Request $request, Conversation $conversation): RedirectResponse
    {
        $data = $request->validate(['body' => ['required', 'string', 'max:4096']], [
            'body.required' => __('Write a note first.'),
        ]);

        DB::transaction(function () use ($request, $conversation, $data) {
            $note = $conversation->notes()->create(['user_id' => $request->user()->id, 'body' => trim($data['body'])]);
            $note->mentioned()->sync(Note::mentionsIn($note->body)->reject(fn ($u) => $u->id === $request->user()->id)->pluck('id'));
        });

        return back();
    }

    public function destroy(Request $request, Note $note): RedirectResponse
    {
        abort_unless($note->user_id === $request->user()->id, 403, __('Only the person who wrote a note can delete it.'));
        $note->delete();

        return back();
    }
}
