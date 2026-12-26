<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** The language to answer in: the person's own choice, else this browser's last choice, else what the browser asks for. */
class SetLocale
{
    /** Languages Sahut speaks, by their own names. */
    public const LOCALES = ['ms' => 'Bahasa Melayu', 'en' => 'English'];

    public const COOKIE = 'locale';

    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $locale = $request->user()->locale ?? $request->cookie(self::COOKIE);

        if (! is_string($locale) || ! isset(self::LOCALES[$locale])) {
            // Browsers ask for Malay as "ms"; anything unknown gets the app's default.
            $locale = str_starts_with((string) $request->getPreferredLanguage(), 'ms') ? 'ms' : config('app.locale');
        }

        app()->setLocale($locale);

        return $next($request);
    }
}
