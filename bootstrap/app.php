<?php

use App\Http\Middleware\EnterDemoShop;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\LimitDemo;
use App\Http\Middleware\SetLocale;
use App\Http\Middleware\SignInToDemo;
use App\Services\Demo;
use App\Support\McpResponse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        then: fn () => Route::group([], base_path('routes/mcp.php')),
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state', Demo::COOKIE]);
        $middleware->validateCsrfTokens(except: ['webhooks/*']);

        // Before anything else: some controllers open the session as soon as their route is matched.
        $middleware->prepend(EnterDemoShop::class);

        $middleware->web(append: [
            SignInToDemo::class,
            SetLocale::class,
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
            LimitDemo::class,
        ]);

        // The reader's language first, so "too many tries" is said in it too.
        $middleware->prependToPriorityList(ThrottleRequests::class, SetLocale::class);
        $middleware->appendToPriorityList(StartSession::class, SignInToDemo::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Every /api answer keeps the standard envelope, errors included.
        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return match (true) {
                $e instanceof ValidationException => McpResponse::error(collect($e->errors())->flatten()->first() ?? 'The given data was invalid.', 422, $e->errors()),
                $e instanceof AuthorizationException, $e instanceof AccessDeniedHttpException => McpResponse::error($e->getMessage() ?: 'Not allowed.', 403),
                $e instanceof ModelNotFoundException, $e instanceof NotFoundHttpException => McpResponse::error('Not found.', 404),
                $e instanceof ThrottleRequestsException => McpResponse::error('Too many requests. Try again shortly.', 429)->withHeaders($e->getHeaders()),
                $e instanceof HttpExceptionInterface => McpResponse::error($e->getMessage() ?: 'Request failed.', $e->getStatusCode()),
                default => McpResponse::error(config('app.debug') ? $e->getMessage() : 'Server error.', 500),
            };
        });
    })->create();
