<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Pictures of people: kept on the private disk and shown to signed-in staff only. */
trait KeepsPhotos
{
    protected function showPhoto(?string $path): StreamedResponse
    {
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        // Its address changes with the picture (photoUrl), so a browser may keep it.
        return Storage::disk('local')->response($path, null, [
            'Cache-Control' => 'private, max-age=604800',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** @return string where the picture is now */
    protected function keepPhoto(Request $request, string $folder): string
    {
        $request->validate(['photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:4096']]);

        $path = $request->file('photo')->store($folder, 'local');
        abort_unless(is_string($path), 500);

        return $path;
    }

    protected function forgetPhoto(?string $path): void
    {
        if ($path) {
            Storage::disk('local')->delete($path);
        }
    }
}
