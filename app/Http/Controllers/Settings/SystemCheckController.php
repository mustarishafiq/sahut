<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Services\SystemCheck;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Settings › System check: what the server still needs, so nothing is found missing by a broken picture. */
class SystemCheckController extends Controller
{
    public function __invoke(Request $request, SystemCheck $check): Response
    {
        return Inertia::render('settings/system', [
            'groups' => $check->run($request->getSchemeAndHttpHost()),
            'checked_at' => now()->toIso8601String(),
        ]);
    }
}
