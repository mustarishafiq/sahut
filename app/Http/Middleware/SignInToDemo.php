<?php

namespace App\Http\Middleware;

use App\Enums\Role;
use App\Models\User;
use App\Services\Demo;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/** A visitor with a copy of the demo shop is its owner, with no password to type. */
class SignInToDemo
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->attributes->has(Demo::COOKIE) && Auth::guest() && $owner = User::where('role', Role::Owner)->oldest('id')->first()) {
            Auth::login($owner);
        }

        return $next($request);
    }
}
