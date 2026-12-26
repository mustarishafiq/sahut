<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Label;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Labels on chats: made from a chat, renamed or removed in Settings › Labels. */
class LabelController extends Controller
{
    /** Settings › Labels. */
    public function index(): Response
    {
        return Inertia::render('settings/labels', [
            'labels' => Label::withCount('conversations')->orderBy('name')->get()
                ->map(fn (Label $l) => [...$l->toChip(), 'chats' => $l->conversations_count]),
        ]);
    }

    /** Make a label (or find it by name), and put it on a chat when one is given. */
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:40'],
            'conversation_id' => ['nullable', 'integer', 'exists:conversations,id'],
        ]);

        $label = Label::named($data['name']);

        if ($data['conversation_id'] ?? null) {
            Conversation::find($data['conversation_id'])->labels()->syncWithoutDetaching([$label->id]);
        } else {
            Inertia::flash('toast', ['type' => 'success', 'message' => __('Label added.')]);
        }

        return back();
    }

    public function update(Request $request, Label $label): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:40', Rule::unique('labels', 'name')->ignore($label->id)],
        ], ['name.unique' => __('There is already a label with this name.')]);

        $label->update(['name' => trim(preg_replace('/\s+/', ' ', $data['name']))]);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Label renamed.')]);

        return back();
    }

    public function destroy(Label $label): RedirectResponse
    {
        $label->delete();
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Label removed.')]);

        return back();
    }
}
