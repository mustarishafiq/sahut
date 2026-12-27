<?php

return [

    // The web server in front that handles https: "*" when only it can reach this app, as in compose.yaml.
    'proxies' => env('TRUSTED_PROXIES'),

];
