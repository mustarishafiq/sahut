<?php

/*
 * The API at /api/mcp/v1 (a self-describing REST catalog). The AI gateway reads the catalog and calls it
 * with X-API-Key; other systems call it with a staff member's API token (Authorization: Bearer).
 * The key made on screen (Settings › API & MCP) is stored hashed; keys here are accepted as well, for rotation.
 */
return [
    'api_keys' => array_values(array_filter(array_map('trim', [
        env('MCP_API_KEY', ''),
        ...explode(',', (string) env('MCP_API_KEYS', '')),
    ]))),

    // Requests per minute per key or token.
    'rate_limit' => (int) env('MCP_RATE_LIMIT', 60),

    // Messages each line may send to a phone number (POST /lines/{line}/messages) per hour. Kept low on purpose:
    // normal numbers get banned for bulk sending, and Sahut is not a broadcast tool.
    'send_to_number_per_hour' => (int) env('CHAT_SEND_TO_NUMBER_PER_HOUR', 30),
];
