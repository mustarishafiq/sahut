<?php

namespace App\Http\Controllers;

use App\Models\Device;
use App\Models\Ticket;
use App\Models\TicketBlock;
use App\Models\TicketRule;
use App\Services\AutoTicketService;
use App\Support\TicketKeywords;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Multi-configuration auto-ticket rules (Settings › Auto-tickets). */
class TicketRuleController extends Controller
{
    public function index(): Response
    {
        $rules = TicketRule::query()
            ->with(['devices:id,name,color,ticket_rule_id,auto_ticket_enabled'])
            ->withCount('tickets')
            ->orderBy('name')
            ->get()
            ->map->toItem();

        $devices = Device::query()
            ->with('ticketRule:id,name')
            ->orderBy('name')
            ->get()
            ->map->toCard();

        return Inertia::render('settings/auto-tickets', [
            'rules' => $rules,
            'devices' => $devices,
            'types' => Ticket::types(),
            'priorities' => Ticket::PRIORITIES,
            'defaultKeywords' => TicketKeywords::defaults(),
            'blocks' => TicketBlock::with('blocker:id,name')->latest('id')->get()->map(fn (TicketBlock $b) => $b->toItem()),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);
        $deviceIds = $data['device_ids'];
        unset($data['device_ids']);

        $rule = TicketRule::create($data);
        $this->syncDevices($rule, $deviceIds);

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Auto-ticket rule saved.')]);

        return back();
    }

    public function update(Request $request, TicketRule $rule): RedirectResponse
    {
        $data = $this->validated($request);
        $deviceIds = $data['device_ids'];
        unset($data['device_ids']);

        $rule->update($data);
        $this->syncDevices($rule, $deviceIds);

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Auto-ticket rule updated.')]);

        return back();
    }

    public function destroy(TicketRule $rule): RedirectResponse
    {
        // Lines linked to this rule lose their rule and turn auto-ticketing off cleanly.
        Device::where('ticket_rule_id', $rule->id)->update(['ticket_rule_id' => null, 'auto_ticket_enabled' => false]);
        $rule->delete();

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Auto-ticket rule removed.')]);

        return back();
    }

    /** Let a blocked sender open tickets again. */
    public function unblock(TicketBlock $block): RedirectResponse
    {
        $block->delete();

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Sender unblocked.')]);

        return back();
    }

    /** Dry-run a sample message against this rule without creating a ticket. */
    public function test(Request $request, TicketRule $rule, AutoTicketService $autoTickets): JsonResponse
    {
        $data = $request->validate([
            'text' => ['required', 'string', 'max:1000'],
            'is_group' => ['boolean'],
            'device_id' => ['nullable', 'integer', 'exists:devices,id'],
            'mentioned_by_gateway' => ['boolean'],
        ]);

        $device = ! empty($data['device_id'])
            ? Device::find($data['device_id'])
            : $rule->devices()->first();

        return response()->json($autoTickets->simulate(
            $rule,
            $device,
            $data['text'],
            (bool) ($data['is_group'] ?? false),
            (bool) ($data['mentioned_by_gateway'] ?? false),
        ));
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'enabled' => ['boolean'],
            'direct_enabled' => ['boolean'],
            'group_enabled' => ['boolean'],
            'keywords' => ['required', 'array', 'min:1'],
            'keywords.*' => ['string', 'max:60'],
            'mention_aliases' => ['nullable', 'array'],
            'mention_aliases.*' => ['string', 'max:40'],
            'default_priority' => ['required', Rule::in(Ticket::PRIORITIES)],
            'default_type' => ['nullable', Rule::in(array_keys(Ticket::TYPES))],
            'auto_detect_type' => ['boolean'],
            'auto_detect_priority' => ['boolean'],
            'device_ids' => ['nullable', 'array'],
            'device_ids.*' => ['integer', 'exists:devices,id'],
        ], [
            'name.required' => __('Give this rule a name.'),
            'keywords.required' => __('Add at least one trigger keyword.'),
            'keywords.min' => __('Add at least one trigger keyword.'),
        ]);

        $keywords = TicketKeywords::normalize($data['keywords']);
        if ($keywords === []) {
            abort(422, __('Add at least one trigger keyword.'));
        }

        return [
            'name' => trim($data['name']),
            'enabled' => (bool) ($data['enabled'] ?? true),
            'direct_enabled' => (bool) ($data['direct_enabled'] ?? true),
            'group_enabled' => (bool) ($data['group_enabled'] ?? true),
            'keywords' => $keywords,
            'mention_aliases' => TicketKeywords::normalize($data['mention_aliases'] ?? [], stripAt: true),
            'default_priority' => $data['default_priority'],
            'default_type' => $data['default_type'] ?: null,
            'auto_detect_type' => (bool) ($data['auto_detect_type'] ?? true),
            'auto_detect_priority' => (bool) ($data['auto_detect_priority'] ?? true),
            'device_ids' => array_values(array_unique(array_map('intval', $data['device_ids'] ?? []))),
        ];
    }

    /**
     * Link the selected lines to this rule and detach any line previously on it that was unchecked.
     * Newly linked lines are turned on by default; lines already linked keep their current on/off switch.
     *
     * @param  list<int>  $deviceIds
     */
    private function syncDevices(TicketRule $rule, array $deviceIds): void
    {
        Device::where('ticket_rule_id', $rule->id)
            ->when($deviceIds !== [], fn ($q) => $q->whereNotIn('id', $deviceIds))
            ->update(['ticket_rule_id' => null, 'auto_ticket_enabled' => false]);

        if ($deviceIds !== []) {
            // Lines not yet on this rule get linked and turned on; lines already on it keep their toggle state.
            Device::whereIn('id', $deviceIds)
                ->where(fn ($q) => $q->whereNull('ticket_rule_id')->orWhere('ticket_rule_id', '!=', $rule->id))
                ->update(['ticket_rule_id' => $rule->id, 'auto_ticket_enabled' => true]);
        }
    }
}
