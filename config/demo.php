<?php

return [

    /*
    | A demo anyone may open: every visitor gets their own copy of a made-up shop, nothing is sent anywhere,
    | and connections, passwords and uploads are switched off. Never turn it on where real chats are kept.
    */

    'enabled' => (bool) env('DEMO_MODE', false),

    // Where the copies are kept, each a small SQLite database.
    'path' => env('DEMO_PATH', storage_path('demo')),

    // How long a visitor's copy is kept, and how many at once. The oldest goes when there are more.
    'hours' => (int) env('DEMO_HOURS', 3),
    'most' => (int) env('DEMO_MOST', 300),

];
