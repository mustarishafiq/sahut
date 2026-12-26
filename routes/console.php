<?php

use App\Models\Setting;
use App\Services\Email\EmailFetcher;
use App\Services\LineMonitor;
use App\Services\SystemCheck;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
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

Schedule::command('lines:check')->everyMinute()->withoutOverlapping();

// Read new email from every connected mailbox. In the background, so a slow mail server never delays line alerts.
Artisan::command('email:fetch', function (EmailFetcher $fetcher) {
    $this->info(json_encode($fetcher->fetchAll()));
})->purpose('Bring new email from connected mailboxes into the Inbox');

Schedule::command('email:fetch')->everyMinute()->withoutOverlapping(15)->runInBackground();
