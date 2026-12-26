<?php

namespace App\Support;

use Illuminate\Http\JsonResponse;
use Illuminate\Pagination\LengthAwarePaginator;

/** The standard envelope of every /api/mcp/v1 answer: {success, message, data, meta} or {success, message, errors}. */
class McpResponse
{
    public static function ok(mixed $data, array $meta = [], ?string $message = null, int $status = 200): JsonResponse
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data, 'meta' => (object) $meta], $status);
    }

    public static function page(LengthAwarePaginator $page, callable $map): JsonResponse
    {
        return self::ok(collect($page->items())->map($map)->values(), [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
        ]);
    }

    public static function error(string $message, int $status, array $errors = []): JsonResponse
    {
        return response()->json(['success' => false, 'message' => $message, 'errors' => (object) $errors], $status);
    }
}
