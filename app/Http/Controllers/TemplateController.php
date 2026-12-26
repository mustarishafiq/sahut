<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Services\GatewayException;
use App\Services\ReplySender;
use App\Services\WhatsAppCloud;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** Approved WhatsApp templates, to write to one customer after the 24 hours are over. One chat at a time, never in bulk. */
class TemplateController extends Controller
{
    public function __construct(private WhatsAppCloud $cloud) {}

    public function index(Conversation $conversation): JsonResponse
    {
        abort_unless($conversation->device->isCloud(), 404);
        try {
            return response()->json(['templates' => $this->cloud->templates($conversation->device)]);
        } catch (GatewayException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }
    }

    public function store(Request $request, Conversation $conversation, ReplySender $sender): JsonResponse
    {
        abort_unless($conversation->device->isCloud(), 404);
        $data = $request->validate([
            'template_id' => ['required', 'string'],
            'values' => ['present', 'array', 'max:20'],
            'values.*' => ['required', 'string', 'max:1000'],
        ], ['values.*.required' => __('Fill in every field.')]);

        try {
            $template = collect($this->cloud->templates($conversation->device))->firstWhere('id', $data['template_id']);
            if (! $template || count($template['fields']) !== count($data['values'])) {
                throw ValidationException::withMessages(['template_id' => __('This template has changed. Choose it again.')]);
            }
            // WhatsApp refuses line breaks inside a template field.
            $values = array_map(fn ($v) => trim((string) preg_replace('/\s+/', ' ', $v)), array_values($data['values']));
            $message = $sender->sendTemplate($conversation, $request->user(), $template, $values);
        } catch (GatewayException $e) {
            throw ValidationException::withMessages(['template_id' => $e->getMessage()]);
        }

        return response()->json(['id' => $message->id], 201);
    }
}
