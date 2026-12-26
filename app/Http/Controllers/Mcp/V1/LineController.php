<?php

namespace App\Http\Controllers\Mcp\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Mcp\V1\SendToNumberRequest;
use App\Http\Resources\Mcp\V1\ConversationResource;
use App\Http\Resources\Mcp\V1\LineResource;
use App\Http\Resources\Mcp\V1\MessageResource;
use App\Models\Device;
use App\Services\Mcp\ChatService;
use App\Support\McpResponse;
use Illuminate\Http\JsonResponse;

class LineController extends Controller
{
    public function __construct(private ChatService $service) {}

    public function index(): JsonResponse
    {
        return McpResponse::ok(LineResource::collection($this->service->lines())->resolve());
    }

    /** The WhatsApp groups this line is in: their ids are what POST /lines/{line}/messages takes for a group. */
    public function groups(Device $line): JsonResponse
    {
        return McpResponse::ok($this->service->groups($line));
    }

    /** One message to one phone number from this line, in its existing chat or a new one. */
    public function send(SendToNumberRequest $request, Device $line): JsonResponse
    {
        $message = $this->service->sendToNumber($line, $request->user(), $request->validated('to'), $request->validated('text'));

        return McpResponse::ok([
            ...(new MessageResource($message))->resolve(),
            'conversation' => (new ConversationResource($message->conversation))->resolve(),
        ], message: 'Message sent.', status: 201);
    }
}
