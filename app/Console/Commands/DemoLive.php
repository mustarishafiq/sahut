<?php

namespace App\Console\Commands;

use App\Services\DemoShop;
use Illuminate\Console\Command;

/**
 * Keeps the made-up shop busy, so the Live page has something to show. Writes only to the lines
 * DemoSeeder made (session cc-demo-…) and sends nothing anywhere.
 */
class DemoLive extends Command
{
    protected $signature = 'demo:live {--minutes=30 : Stop after this long} {--pause=6 : Seconds between messages} {--backfill : Only write the last three hours, then stop}';

    protected $description = 'Make the demo shop\'s customers write and its team reply, for the Live page';

    public function handle(DemoShop $shop): int
    {
        if ($shop->lines()->isEmpty() || $shop->team()->isEmpty()) {
            $this->error('There is no demo shop here. Run: php artisan db:seed --class=DemoSeeder');

            return self::FAILURE;
        }

        if ($this->option('backfill')) {
            $shop->backfill();

            return self::SUCCESS;
        }

        $until = now()->addMinutes((int) $this->option('minutes'));
        while (now()->lt($until)) {
            $this->line((string) $shop->step());
            sleep(max(1, (int) $this->option('pause')));
        }

        return self::SUCCESS;
    }
}
