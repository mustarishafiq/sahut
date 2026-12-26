<?php

return [
    // Days and hours in reports are counted in this time zone.
    'timezone' => env('REPORTS_TIMEZONE', 'Asia/Kuala_Lumpur'),

    // A first reply within this many minutes counts as on time.
    'reply_target_minutes' => (int) env('REPLY_TARGET_MINUTES', 15),
];
