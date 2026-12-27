<?php

namespace App\Http\Middleware;

use App\Services\Demo;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** In the public demo, work in this visitor's own copy of the shop. Before the session starts, which is kept in it too. */
class EnterDemoShop
{
    public function __construct(private Demo $demo) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (Demo::on() && $this->demo->enter($request->cookies->get(Demo::COOKIE))) {
            $request->attributes->set(Demo::COOKIE, $request->cookies->get(Demo::COOKIE));
        }

        return $next($request);
    }
}
