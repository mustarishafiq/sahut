<?php

namespace App\Http\Middleware;

use App\Models\Conversation;
use App\Models\Device;
use App\Models\User;
use App\Services\Demo;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'demo' => Demo::on(),
            'locale' => app()->getLocale(),
            'locales' => SetLocale::LOCALES,
            'auth' => [
                'user' => $request->user(),
                'manager' => (bool) $request->user()?->isManager(),
            ],
            // Pictures of the team by person, for wherever a name of theirs is (StaffAvatar).
            'staffPhotos' => fn () => $request->user()
                ? User::whereNotNull('photo_path')->get(['id', 'photo_path'])->mapWithKeys(fn (User $u) => [$u->id => $u->photoUrl()])
                : [],
            // Unread messages in open conversations, for the badge on Inbox.
            'unreadTotal' => fn () => $request->user() ? (int) Conversation::where('status', 'open')->sum('unread_count') : 0,
            // Linked numbers that are off right now, for the warnings in the rail and the Inbox.
            'linesDown' => fn () => $request->user()
                ? Device::linked()->where('status', '!=', 'open')->orderBy('id')->get(['id', 'name', 'color', 'channel', 'status', 'offline_since'])
                : [],
            // Every line with its open conversations, for the menu on wide screens.
            'menuLines' => fn () => $request->user()
                ? Device::query()
                    ->select(['id', 'name', 'color'])
                    ->withCount(['conversations as open_count' => fn ($q) => $q->where('status', 'open')])
                    ->orderBy('id')
                    ->get()
                : [],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
