<?php

namespace App\Http\Controllers\Settings;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\Invitation;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Settings › Team: who has an account, what they may do, and invitations. */
class TeamController extends Controller
{
    public function index(Request $request): Response
    {
        $me = $request->user();

        return Inertia::render('settings/team', [
            'members' => User::withCount(['assignedConversations as open_chats' => fn ($q) => $q->where('status', 'open')])
                ->orderBy('name')->get()
                ->map(fn (User $u) => [
                    'id' => $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'role' => $u->role,
                    'open_chats' => (int) $u->getAttribute('open_chats'),
                    'me' => $u->is($me),
                    'editable' => ! $u->is($me) && $me->manages($u->role),
                ]),
            'invitations' => Invitation::latest('id')->get()->map(fn (Invitation $i) => [
                'id' => $i->id,
                'email' => $i->email,
                'role' => $i->role,
                'expires_at' => $i->expires_at->toIso8601String(),
                'expired' => $i->expires_at->isPast(),
                'editable' => $me->manages($i->role),
            ]),
            'roles' => $this->roles($me),
            'days' => Invitation::DAYS,
        ]);
    }

    /** Make an invite link. Inviting the same address again replaces the earlier link. */
    public function invite(Request $request): RedirectResponse
    {
        $request->merge(['email' => Str::lower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255', Rule::unique(User::class)],
            'role' => ['required', Rule::in($this->roles($request->user()))],
        ], ['email.unique' => __('This person already has an account.')]);

        $earlier = Invitation::firstWhere('email', $data['email']);
        abort_if($earlier && ! $request->user()->manages($earlier->role), 403);

        $token = Str::random(48);
        Invitation::updateOrCreate(['email' => $data['email']], [
            'role' => $data['role'],
            'token_hash' => hash('sha256', $token),
            'invited_by' => $request->user()->id,
            'expires_at' => now()->addDays(Invitation::DAYS),
        ]);
        Inertia::flash('secret', ['kind' => 'invite', 'value' => route('invite.show', $token), 'name' => $data['email']]);

        return back();
    }

    public function cancel(Request $request, Invitation $invitation): RedirectResponse
    {
        abort_unless($request->user()->manages($invitation->role), 403);
        $invitation->delete();
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Invitation cancelled.')]);

        return back();
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()->manages($user->role), 403);
        $data = $request->validate(['role' => ['required', Rule::in($this->roles($request->user()))]]);

        DB::transaction(function () use ($user, $data) {
            $this->keepAnOwner($user, Role::from($data['role']));
            $user->forceFill(['role' => $data['role']])->save();
        });
        Inertia::flash('toast', ['type' => 'success', 'message' => __(':name\'s role changed.', ['name' => $user->name])]);

        return to_route($request->user()->refresh()->isManager() ? 'team.index' : 'profile.edit');
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        abort_if($user->is($request->user()), 403, __('Delete your own account in Settings › Account.'));
        abort_unless($request->user()->manages($user->role), 403);

        $user->removeAccount();
        Inertia::flash('toast', ['type' => 'success', 'message' => __(':name removed.', ['name' => $user->name])]);

        return back();
    }

    /** @return list<string> The roles this person may give to others. */
    private function roles(User $user): array
    {
        return array_values(array_map(fn (Role $r) => $r->value, array_filter(Role::cases(), fn (Role $r) => $user->manages($r))));
    }

    private function keepAnOwner(User $user, Role $next): void
    {
        User::where('role', Role::Owner)->lockForUpdate()->get(['id']);

        if ($next !== Role::Owner && $user->isLastOwner()) {
            throw ValidationException::withMessages(['role' => __('There must be at least one owner.')]);
        }
    }
}
