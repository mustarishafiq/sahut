<?php

namespace App\Http\Controllers\Mcp\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Mcp\V1\PageRequest;
use App\Http\Resources\Mcp\V1\AgentResource;
use App\Http\Resources\Mcp\V1\AlertResource;
use App\Mcp\Documentation\McpV1Endpoints;
use App\Services\Mcp\ChatService;
use App\Support\McpResponse;
use Illuminate\Http\JsonResponse;

class OverviewController extends Controller
{
    public function __construct(private ChatService $service) {}

    public function catalog(): JsonResponse
    {
        return McpResponse::ok(McpV1Endpoints::all(), ['application' => config('app.name'), 'version' => 'v1']);
    }

    public function summary(): JsonResponse
    {
        return McpResponse::ok($this->service->summary());
    }

    public function alerts(PageRequest $request): JsonResponse
    {
        return McpResponse::page($this->service->alerts($request->integer('per_page', 20)), fn ($a) => (new AlertResource($a))->resolve());
    }

    public function agents(): JsonResponse
    {
        return McpResponse::ok(AgentResource::collection($this->service->agents())->resolve());
    }
}
