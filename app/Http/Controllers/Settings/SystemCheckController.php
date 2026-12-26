<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\AlertController;
use App\Http\Controllers\Controller;
use App\Services\SystemCheck;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Settings › System: who is told when a line goes off, and what the server still needs, so nothing is found missing by a broken picture. */
class SystemCheckController extends Controller
{
    public function __invoke(Request $request, SystemCheck $check): Response
    {
        return Inertia::render('settings/system', [
            'alerts' => AlertController::props(),
            // Looks at the gateway, the disk and more, so the page does not wait for it.
            'check' => Inertia::defer(fn () => [
                'groups' => $check->run($request->getSchemeAndHttpHost()),
                'at' => now()->toIso8601String(),
            ]),
        ]);
    }
}
