<?php

namespace App\Providers;

use App\Models\User;
use App\Services\Demo;
use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();

        // Nothing leaves the public demo, whatever a page asks for.
        if (Demo::on()) {
            Http::fake();
            config(['mail.default' => 'array']);
        }

        // Owners and admins: lines, shared settings and people.
        Gate::define('manage', fn (User $user) => $user->isManager());

        // Per key or token, so one busy client cannot starve the others.
        RateLimiter::for('mcp', fn (Request $request) => Limit::perMinute(max(1, (int) config('mcp.rate_limit', 60)))
            ->by($request->attributes->get('mcp_client_id', $request->ip())));
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
