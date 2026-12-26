<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'wa_gateway' => [
        'url' => env('WA_GATEWAY_URL', 'http://127.0.0.1:3010'),
        'token' => env('WA_GATEWAY_TOKEN'),
        // Where the gateway posts incoming messages; defaults to APP_URL.
        'webhook_base' => env('WA_GATEWAY_WEBHOOK_BASE'),
        // The largest file the gateway passes on (its own WA_GATEWAY_MAX_MEDIA_MB); PHP's limits must fit it.
        'max_media_mb' => (int) env('WA_GATEWAY_MAX_MEDIA_MB', 16),
    ],

    // Official WhatsApp numbers: Meta's Cloud API. Tokens are entered per line on the Lines page.
    'whatsapp_cloud' => [
        'url' => env('WHATSAPP_CLOUD_URL', 'https://graph.facebook.com'),
        'version' => env('WHATSAPP_CLOUD_VERSION', 'v27.0'),
    ],

    // Turns voice notes recorded in the browser into Ogg Opus, which WhatsApp plays as a voice note.
    'ffmpeg' => [
        'path' => env('FFMPEG_PATH', 'ffmpeg'),
    ],

    // Fallback channel for line alerts when no WhatsApp number is online.
    'telegram' => [
        'bot_token' => env('TELEGRAM_BOT_TOKEN'),
    ],

    'alerts' => [
        // How long a number must stay off before IT is told (the gateway reconnects short drops by itself).
        'grace_minutes' => (int) env('ALERT_GRACE_MINUTES', 2),
        // Times in alert messages are written in this zone.
        'timezone' => env('ALERT_TIMEZONE', 'Asia/Kuala_Lumpur'),
    ],

];
