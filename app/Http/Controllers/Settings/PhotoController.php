<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Concerns\KeepsPhotos;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Your own picture, which the team sees wherever your name is. */
class PhotoController extends Controller
{
    use KeepsPhotos;

    public function show(User $user): StreamedResponse
    {
        return $this->showPhoto($user->photo_path);
    }

    public function store(Request $request): RedirectResponse
    {
        return $this->change($request, $this->keepPhoto($request, 'staff'));
    }

    public function destroy(Request $request): RedirectResponse
    {
        return $this->change($request, null);
    }

    private function change(Request $request, ?string $path): RedirectResponse
    {
        $user = $request->user();
        $old = $user->photo_path;
        $user->forceFill(['photo_path' => $path])->save();
        $this->forgetPhoto($old);

        return back();
    }
}
