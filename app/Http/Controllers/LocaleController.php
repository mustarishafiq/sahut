<?php

namespace App\Http\Controllers;

use App\Http\Middleware\SetLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Change the language: kept with the account when signed in, and in this browser for the sign-in pages. */
class LocaleController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $locale = $request->validate(['locale' => ['required', Rule::in(array_keys(SetLocale::LOCALES))]])['locale'];

        $request->user()?->forceFill(['locale' => $locale])->save();

        return response()->json(['locale' => $locale])->withCookie(cookie()->forever(SetLocale::COOKIE, $locale));
    }
}
