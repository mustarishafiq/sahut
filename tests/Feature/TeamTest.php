<?php

use App\Enums\Role;
use App\Models\Invitation;
use App\Models\User;
use Illuminate\Support\Facades\DB;

function invitation(string $email = 'new@example.com', string $role = 'agent', int $days = 7): string
{
    $token = str_repeat('a', 48);
    Invitation::create(['email' => $email, 'role' => $role, 'token_hash' => hash('sha256', $token), 'expires_at' => now()->addDays($days)]);

    return $token;
}

$join = ['name' => 'New Person', 'password' => 'a-long-password', 'password_confirmation' => 'a-long-password'];

test('nobody can sign up by themselves', function () {
    $this->get('/register')->assertNotFound();
    $this->post('/register', ['name' => 'X', 'email' => 'x@example.com', 'password' => 'password', 'password_confirmation' => 'password'])->assertNotFound();
    expect(User::count())->toBe(0);
});

test('an invite link makes one account, with the invited address and role', function () use ($join) {
    $token = invitation();

    $this->get("/invite/{$token}")->assertOk();
    $this->post("/invite/{$token}", [...$join, 'email' => 'other@example.com', 'role' => 'owner'])->assertRedirect('/inbox');
    $this->assertAuthenticated();

    $user = User::sole();
    expect($user->email)->toBe('new@example.com')->and($user->role)->toBe(Role::Agent)->and(Invitation::count())->toBe(0);

    auth()->logout();
    $this->post("/invite/{$token}", $join)->assertSessionHasErrors('name');
    expect(User::count())->toBe(1);
});

test('an old or unknown invite link does nothing', function () use ($join) {
    $token = invitation(days: -1);

    $this->post("/invite/{$token}", $join)->assertSessionHasErrors('name');
    $this->post('/invite/nonsense', $join)->assertSessionHasErrors('name');
    $this->assertGuest();
});

test('inviting keeps only the hash, and inviting again replaces the link', function () {
    $this->actingAs(User::factory()->create());
    $this->post('/settings/team/invitations', ['email' => ' New@Example.com ', 'role' => 'admin'])->assertSessionHasNoErrors();
    $first = Invitation::sole()->token_hash;
    $this->post('/settings/team/invitations', ['email' => 'new@example.com', 'role' => 'agent'])->assertSessionHasNoErrors();

    expect(Invitation::sole()->token_hash)->not->toBe($first)->and(Invitation::sole()->role)->toBe(Role::Agent);
});

test('agents reach chats but not shared settings, lines or people', function () {
    $this->actingAs(User::factory()->agent()->create());

    foreach (['/', '/inbox', '/tickets', '/customers', '/reports', '/settings', '/settings/lines', '/settings/account', '/settings/connections'] as $path) {
        $this->get($path)->assertOk();
    }
    foreach (['/settings/team', '/settings/labels', '/settings/auto-tickets', '/settings/system'] as $path) {
        $this->get($path)->assertForbidden();
    }
    $this->post('/lines', [])->assertForbidden();
    $this->post('/lines/connected', [])->assertForbidden();
    $this->post('/settings/api/mcp-key')->assertForbidden();
    $this->post('/settings/team/invitations', ['email' => 'a@example.com', 'role' => 'agent'])->assertForbidden();
});

test('an admin looks after agents only', function () {
    $owner = User::factory()->create();
    $agent = User::factory()->agent()->create();
    $this->actingAs(User::factory()->admin()->create());

    $this->post('/settings/team/invitations', ['email' => 'a@example.com', 'role' => 'admin'])->assertSessionHasErrors('role');
    $this->patch("/settings/team/{$agent->id}", ['role' => 'admin'])->assertSessionHasErrors('role');
    $this->patch("/settings/team/{$owner->id}", ['role' => 'agent'])->assertForbidden();
    $this->delete("/settings/team/{$owner->id}")->assertForbidden();
    $this->delete("/settings/team/{$agent->id}")->assertRedirect();
    expect(User::find($agent->id))->toBeNull();
});

test('removing someone ends their sessions and API tokens', function () {
    $agent = User::factory()->agent()->create();
    $token = $agent->createToken('script')->plainTextToken;
    DB::table('sessions')->insert(['id' => 's1', 'user_id' => $agent->id, 'payload' => '', 'last_activity' => time()]);

    $this->actingAs(User::factory()->create())->delete("/settings/team/{$agent->id}")->assertRedirect();

    expect(DB::table('sessions')->where('id', 's1')->exists())->toBeFalse()->and(DB::table('personal_access_tokens')->count())->toBe(0);
    $this->withToken($token)->getJson('/api/mcp/v1/summary')->assertUnauthorized();
});

test('the last owner cannot step down or delete their account', function () {
    $owner = User::factory()->create();
    $this->actingAs($owner);

    $this->patch("/settings/team/{$owner->id}", ['role' => 'agent'])->assertSessionHasErrors('role');
    $this->delete('/settings/account', ['password' => 'password'])->assertSessionHasErrors('password');
    expect($owner->refresh()->role)->toBe(Role::Owner);
});

test('the server command makes the first owner', function () {
    $this->artisan('sahut:owner', ['email' => 'Me@example.com'])
        ->expectsQuestion('Name', 'Me')->expectsQuestion('Password', 'a-long-password')->assertSuccessful();
    expect(User::sole()->role)->toBe(Role::Owner)->and(User::sole()->email)->toBe('me@example.com');

    $agent = User::factory()->agent()->create();
    $this->artisan('sahut:owner', ['email' => $agent->email])->assertSuccessful();
    expect($agent->refresh()->role)->toBe(Role::Owner);
});
