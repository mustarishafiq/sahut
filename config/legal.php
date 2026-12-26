<?php

return [
    // Who runs this installation, as named on the public privacy, terms and data deletion pages.
    'company' => env('LEGAL_COMPANY', env('APP_NAME', 'Sahut')),

    // Where people write to about their data. Shown to the public; without it the pages point to the chat itself.
    'email' => env('LEGAL_EMAIL'),

    // Change this whenever the text of a page changes.
    'updated' => '2026-12-25',
];
