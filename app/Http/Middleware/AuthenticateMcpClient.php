<?php

namespace App\Http\Middleware;

use App\Models\Setting;
use App\Support\McpResponse;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Who is calling the API:
 *   X-API-Key        An AI gateway or another system with the MCP key: client "mcp", no staff member.
 *   Bearer <token>   a staff member's API token: client "token", acting as that person.
 */
class AuthenticateMcpClient
{
    public const KEY_HASH = 'mcp.key_hash';

    public const KEY_LAST_USED = 'mcp.key_last_used_at';

    public const ALLOW_AI_SEND = 'mcp.allow_send';

    public function handle(Request $request, Closure $next): Response
    {
        if ($key = $request->header('X-API-Key')) {
            if (! $this->validKey($key)) {
                return McpResponse::error('Invalid API key.', 401);
            }
            $request->attributes->set('mcp_client', 'mcp');
            $request->attributes->set('mcp_client_id', 'mcp:'.substr(hash('sha256', $key), 0, 12));
            Setting::put(self::KEY_LAST_USED, now()->toIso8601String());

            return $next($request);
        }

        if ($bearer = $request->bearerToken()) {
            $token = PersonalAccessToken::findToken($bearer);
            if (! $token || ($token->expires_at && $token->expires_at->isPast()) || ! $token->tokenable) {
                return McpResponse::error('The API token is invalid or has been revoked.', 401);
            }
            $token->forceFill(['last_used_at' => now()])->save();
            Auth::setUser($token->tokenable->withAccessToken($token));
            $request->attributes->set('mcp_client', 'token');
            $request->attributes->set('mcp_client_id', 'token:'.$token->id);

            return $next($request);
        }

        return McpResponse::error('Send X-API-Key or Authorization: Bearer <API token>.', 401);
    }

    private function validKey(string $key): bool
    {
        foreach (config('mcp.api_keys', []) as $allowed) {
            if (hash_equals($allowed, $key)) {
                return true;
            }
        }
        $stored = Setting::get(self::KEY_HASH);

        return $stored !== null && hash_equals($stored, hash('sha256', $key));
    }
}
