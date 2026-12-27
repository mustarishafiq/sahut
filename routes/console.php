<?php

use App\Models\Setting;
use App\Services\Demo;
use App\Services\Email\EmailFetcher;
use App\Services\LineMonitor;
use App\Services\SystemCheck;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Line alerts: check every linked number each minute and tell IT about any that went off or came back.
Artisan::command('lines:check', function (LineMonitor $monitor) {
    Setting::put(SystemCheck::SCHEDULER_RAN, now()->toIso8601String());
    $r = $monitor->check();
    $this->info(json_encode($r, JSON_UNESCAPED_UNICODE));
})->purpose('Check linked WhatsApp numbers and alert IT about any that are off');

Schedule::command('lines:check')->everyMinute()->withoutOverlapping()->skip(fn () => Demo::on());

// Read new email from every connected mailbox. In the background, so a slow mail server never delays line alerts.
Artisan::command('email:fetch', function (EmailFetcher $fetcher) {
    $this->info(json_encode($fetcher->fetchAll()));
})->purpose('Bring new email from connected mailboxes into the Inbox');

Schedule::command('email:fetch')->everyMinute()->withoutOverlapping(15)->runInBackground()->skip(fn () => Demo::on());

// The public demo: a fresh model shop, so its chats are always from today, and old visitors' copies cleared away.
Artisan::command('demo:refresh', function (Demo $demo) {
    if (! Demo::on()) {
        $this->error('DEMO_MODE is off.');

        return 1;
    }
    $demo->refresh();
    $this->info('The demo shop is fresh.');

    return 0;
})->purpose('Make the public demo\'s shop afresh and clear away old copies');

Schedule::command('demo:refresh')->everyTenMinutes()->withoutOverlapping(10)->when(fn () => Demo::on());

// A copy of the database every night, the last seven kept, where BACKUP_PATH says. SQLite only; pictures and files are not in it.
Artisan::command('db:backup', function () {
    $folder = rtrim((string) config('database.backup_path'), '/');
    if ($folder === '' || DB::getDriverName() !== 'sqlite') {
        $this->error('Set BACKUP_PATH, and use SQLite.');

        return 1;
    }
    File::ensureDirectoryExists($folder);
    $file = $folder.'/sahut-'.now()->format('Y-m-d-His').'.sqlite';
    DB::statement('vacuum into ?', [$file]);
    $copies = File::glob($folder.'/sahut-*.sqlite');
    rsort($copies);
    File::delete(array_slice($copies, 7));
    $this->info($file);

    return 0;
})->purpose('Copy the database to BACKUP_PATH, keeping the last seven');

Schedule::command('db:backup')->dailyAt('03:20')->when(fn () => (string) config('database.backup_path') !== '');
