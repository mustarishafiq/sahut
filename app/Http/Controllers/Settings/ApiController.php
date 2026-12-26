<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Middleware\AuthenticateMcpClient;
use App\Models\Setting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Settings › AI access (the key the AI gateway uses, whether AI may reply) and Settings › API tokens (each person's own tokens).
 * A new key or token is shown once (flashed) and only its hash is kept.
 */
class ApiController extends Controller
{
    /** Settings › AI access: the system-wide key and whether AI may reply. */
    public function mcp(): Response
    {
        $base = rtrim(config('app.url'), '/');

        return Inertia::render('settings/ai-access', [
            'mcp' => [
                'base_url' => $base,
                'catalog_url' => $base.'/api/mcp/v1/catalog',
                'has_key' => Setting::get(AuthenticateMcpClient::KEY_HASH) !== null,
                'env_keys' => count(config('mcp.api_keys', [])),
                'key_last_used_at' => Setting::get(AuthenticateMcpClient::KEY_LAST_USED),
                'allow_send' => Setting::get(AuthenticateMcpClient::ALLOW_AI_SEND) === '1',
                'rate_limit' => (int) config('mcp.rate_limit'),
            ],
        ]);
    }

    /** Settings › API tokens: this person's own tokens. */
    public function tokens(Request $request): Response
    {
        return Inertia::render('settings/tokens', [
            'rate_limit' => (int) config('mcp.rate_limit'),
            'tokens' => $request->user()->tokens()->latest('id')->get()->map(fn ($t) => [
                'id' => $t->id,
                'name' => $t->name,
                'last_used_at' => $t->last_used_at?->toIso8601String(),
                'created_at' => $t->created_at->toIso8601String(),
            ]),
        ]);
    }

    public function generateKey(): RedirectResponse
    {
        $key = 'cc_mcp_'.Str::random(48);
        Setting::put(AuthenticateMcpClient::KEY_HASH, hash('sha256', $key));
        Setting::put(AuthenticateMcpClient::KEY_LAST_USED, null);
        Inertia::flash('secret', ['kind' => 'mcp', 'value' => $key]);

        return back();
    }

    public function revokeKey(): RedirectResponse
    {
        Setting::put(AuthenticateMcpClient::KEY_HASH, null);
        Setting::put(AuthenticateMcpClient::KEY_LAST_USED, null);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'MCP key revoked. The AI gateway can no longer sign in with it.']);

        return back();
    }

    public function updateSend(Request $request): RedirectResponse
    {
        $allow = $request->validate(['allow_send' => ['required', 'boolean']])['allow_send'];
        Setting::put(AuthenticateMcpClient::ALLOW_AI_SEND, $allow ? '1' : '0');
        Inertia::flash('toast', ['type' => 'success', 'message' => $allow ? 'AI can now reply to customers.' : 'AI can now only read.']);

        return back();
    }

    public function createToken(Request $request): RedirectResponse
    {
        $name = $request->validate(['name' => ['required', 'string', 'max:60']])['name'];
        $token = $request->user()->createToken($name);
        Inertia::flash('secret', ['kind' => 'token', 'value' => $token->plainTextToken, 'name' => $name]);

        return back();
    }

    public function revokeToken(Request $request, int $token): RedirectResponse
    {
        $request->user()->tokens()->whereKey($token)->delete();
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Token revoked.']);

        return back();
    }
}
