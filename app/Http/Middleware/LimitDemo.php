<?php

namespace App\Http\Middleware;

use App\Services\Demo;
use App\Services\DemoShop;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/** What a demo visitor may do: anything with the chats and customers, nothing with connections, passwords or files. */
class LimitDemo
{
    /** Changes a visitor may make. Everything else that changes something is refused. */
    private const MAY_CHANGE = [
        'locale', 'messages.store', 'notes.*', 'tickets.*', 'conversations.*', 'labels.*',
        'ticket-rules.*', 'devices.update', 'devices.auto-ticket', 'profile.update', 'team.update',
    ];

    /** Pages that show this server, ask for a password nobody has, or ask a real service. */
    private const MAY_NOT_SEE = ['system.check', 'security.edit', 'password.confirm', 'devices.status', 'devices.groups', 'two-factor.*', 'storage.*'];

    public function __construct(private Demo $demo, private DemoShop $shop) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! Demo::on()) {
            return $next($request);
        }

        if ($request->routeIs('logout')) {
            return $this->leave($request);
        }

        $refused = $request->isMethodSafe()
            ? $request->routeIs(...self::MAY_NOT_SEE)
            : ! $request->routeIs(...self::MAY_CHANGE) || $request->allFiles() !== [];

        if ($refused) {
            $why = __('This part is switched off in the demo.');
            if ($request->expectsJson()) {
                return response()->json(['message' => $why], 403);
            }
            Inertia::flash('toast', ['type' => 'info', 'message' => $why]);

            return back(fallback: route('home'));
        }

        if ($request->attributes->has(Demo::COOKIE) && $request->user() && $request->routeIs('live.pulse', 'home', 'inbox')) {
            $this->demo->live((string) $request->attributes->get(Demo::COOKIE), $this->shop, $request->user(), $request->routeIs('live.pulse') ? 6 : 25);
        }

        $response = $next($request);
        $response->headers->set('X-Robots-Tag', 'noindex');

        return $response;
    }

    /** Leaving throws the copy away. */
    private function leave(Request $request): Response
    {
        if ($shop = $request->attributes->get(Demo::COOKIE)) {
            // After the answer: the session is still written to the copy when the request ends.
            app()->terminating(fn () => $this->demo->forget($shop));
        }

        return to_route('login')->withCookie(cookie()->forget(Demo::COOKIE));
    }
}
