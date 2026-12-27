<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\KeepsPhotos;
use App\Models\Conversation;
use App\Models\Requester;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The picture of a customer that the team adds: seen by staff only, on every line the customer writes to. */
class CustomerPhotoController extends Controller
{
    use KeepsPhotos;

    public function show(Requester $requester): StreamedResponse
    {
        return $this->showPhoto($requester->photo_path);
    }

    public function store(Request $request, Conversation $conversation): RedirectResponse
    {
        $key = $this->keyFor($conversation);
        $path = $this->keepPhoto($request, 'customers');

        $requester = Requester::firstOrNew($key);
        $old = $requester->photo_path;
        $requester->fill(['photo_path' => $path, 'updated_by' => $request->user()->id])->save();
        $this->forgetPhoto($old);

        return back();
    }

    public function destroy(Request $request, Conversation $conversation): RedirectResponse
    {
        $requester = Requester::where($this->keyFor($conversation))->first();

        if ($requester?->photo_path) {
            $old = $requester->photo_path;
            $requester->update(['photo_path' => null, 'updated_by' => $request->user()->id]);
            $this->forgetPhoto($old);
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
}
