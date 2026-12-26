<?php

namespace App\Http\Controllers\Mcp\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Mcp\V1\ListConversationsRequest;
use App\Http\Requests\Mcp\V1\MessageFeedRequest;
use App\Http\Requests\Mcp\V1\PageRequest;
use App\Http\Requests\Mcp\V1\SendMessageRequest;
use App\Http\Requests\Mcp\V1\UpdateConversationRequest;
use App\Http\Resources\Mcp\V1\ConversationResource;
use App\Http\Resources\Mcp\V1\MessageResource;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Mcp\ChatService;
use App\Support\McpResponse;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\HeaderUtils;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ConversationController extends Controller
{
    public function __construct(private ChatService $service) {}

    public function index(ListConversationsRequest $request): JsonResponse
    {
        return McpResponse::page($this->service->conversations($request->validated()), fn ($c) => (new ConversationResource($c))->resolve());
    }

    /** New messages across all chats, for polling. */
    public function feed(MessageFeedRequest $request): JsonResponse
    {
        $messages = $this->service->feed($request->validated());

        return McpResponse::ok(
            $messages->map(fn ($m) => [
                ...(new MessageResource($m))->resolve(),
                'conversation' => (new ConversationResource($m->conversation))->resolve(),
            ])->values(),
            ['last_id' => $messages->last()?->id ?? $request->integer('after_id') ?: null, 'count' => $messages->count()],
        );
    }

    /** The stored file of one message (voice note, picture, document), as raw bytes. */
    public function media(Message $message): StreamedResponse|JsonResponse
    {
        if (! $message->hasStoredFile()) {
            return McpResponse::error($message->media_mime ? 'This message\'s file was not stored, so it cannot be downloaded.' : 'This message has no file.', 404);
        }

        if (! $message->media_name) {
            $message->media_name = "message-{$message->id}";
        }

        return $message->fileResponse(HeaderUtils::DISPOSITION_ATTACHMENT);
    }

    public function show(Conversation $conversation): JsonResponse
    {
        $conversation->load(['device:id,channel,name,color', 'assignee:id,name']);
        $latest = $conversation->messages()->with('user:id,name')->orderByDesc('sent_at')->orderByDesc('id')->limit(20)->get()->reverse()->values();

        return McpResponse::ok([
            ...(new ConversationResource($conversation))->resolve(),
            'latest_messages' => MessageResource::collection($latest)->resolve(),
        ]);
    }

    public function messages(PageRequest $request, Conversation $conversation): JsonResponse
    {
        return McpResponse::page($this->service->messages($conversation, $request->integer('per_page', 50)), fn ($m) => (new MessageResource($m))->resolve());
    }

    public function update(UpdateConversationRequest $request, Conversation $conversation): JsonResponse
    {
        return McpResponse::ok((new ConversationResource($this->service->update($conversation, $request->validated())))->resolve(), message: 'Conversation updated.');
    }

    public function reply(SendMessageRequest $request, Conversation $conversation): JsonResponse
    {
        $message = $this->service->reply($conversation->load('device'), $request->user(), $request->validated('text'));

        return McpResponse::ok((new MessageResource($message))->resolve(), message: 'Message sent.', status: 201);
    }
}
