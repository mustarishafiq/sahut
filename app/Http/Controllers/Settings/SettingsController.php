<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\AlertController;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AuthenticateMcpClient;
use App\Models\Device;
use App\Models\Invitation;
use App\Models\Label;
use App\Models\Setting;
use App\Models\TicketRule;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Settings: every page of it, with how things stand now. */
class SettingsController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $alerts = $user->isManager() ? AlertController::summary() : null;

        return Inertia::render('settings/index', [
            'lines' => [
                'total' => Device::count(),
                'off' => Device::linked()->where('status', '!=', 'open')->count(),
                'unlinked' => Device::whereNull('linked_at')->where('status', '!=', 'open')->count(),
            ],
            'tokens' => $user->tokens()->count(),
            'shared' => $alerts === null ? null : [
                'people' => User::count(),
                'invited' => Invitation::where('expires_at', '>', now())->count(),
                'labels' => Label::count(),
                'rules' => TicketRule::where('enabled', true)->count(),
                'ai_key' => Setting::get(AuthenticateMcpClient::KEY_HASH) !== null || config('mcp.api_keys', []) !== [],
                'ai_reply' => Setting::get(AuthenticateMcpClient::ALLOW_AI_SEND) === '1',
                'alerts' => filled($alerts['it_whatsapp']) || $alerts['telegram'],
            ],
        ]);
    }
}
