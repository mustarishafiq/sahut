<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/** One line per API call in storage/logs/api-*.log: endpoint, client, request id, duration, status. Never the body. */
class LogMcpRequest
{
    public function handle(Request $request, Closure $next): Response
    {
        $started = hrtime(true);
        $requestId = $request->header('X-Request-Id') ?: (string) Str::uuid();

        $response = $next($request);
        $response->headers->set('X-Request-Id', $requestId);

        Log::channel('api')->info('api', [
            'request_id' => $requestId,
            'method' => $request->method(),
            'path' => '/'.$request->path(),
            'client' => $request->attributes->get('mcp_client_id', 'anonymous'),
            'user' => $request->user()?->id,
            'status' => $response->getStatusCode(),
            'ms' => round((hrtime(true) - $started) / 1e6, 1),
        ]);

        return $response;
    }
}
