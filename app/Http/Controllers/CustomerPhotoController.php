<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Requester;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The picture of a customer that the team adds: seen by staff only, on every line the customer writes to. */
class CustomerPhotoController extends Controller
{
    public function show(Requester $requester): StreamedResponse
    {
        abort_unless($requester->photo_path && Storage::disk('local')->exists($requester->photo_path), 404);

        // Its address changes with the picture (photoUrl), so a browser may keep it.
        return Storage::disk('local')->response($requester->photo_path, null, [
            'Cache-Control' => 'private, max-age=604800',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function store(Request $request, Conversation $conversation): RedirectResponse
    {
        $key = $this->keyFor($conversation);
        $request->validate(['photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:4096']]);

        $requester = Requester::firstOrNew($key);
        $old = $requester->photo_path;
        $requester->fill(['photo_path' => $request->file('photo')->store('customers', 'local'), 'updated_by' => $request->user()->id])->save();
        $this->forget($old);

        return back();
    }

    public function destroy(Request $request, Conversation $conversation): RedirectResponse
    {
        $requester = Requester::where($this->keyFor($conversation))->first();

        if ($requester?->photo_path) {
            $old = $requester->photo_path;
            $requester->update(['photo_path' => null, 'updated_by' => $request->user()->id]);
            $this->forget($old);
        }

        return back();
    }

    /** @return array{phone: string}|array{email: string} */
    private function keyFor(Conversation $conversation): array
    {
        $key = $conversation->is_group ? null : Requester::keyFor($conversation);
        abort_unless($key !== null, 422, __('A group chat has no single customer.'));

        return $key;
    }

    private function forget(?string $path): void
    {
        if ($path) {
            Storage::disk('local')->delete($path);
        }
    }
}
