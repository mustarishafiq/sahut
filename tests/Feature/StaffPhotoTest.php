<?php

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(fn () => Storage::fake('local'));

test('someone on the team adds a picture that the whole team sees', function () {
    $user = User::factory()->create();
    $mate = User::factory()->create();

    $this->actingAs($user)
        ->post('/settings/account/photo', ['photo' => UploadedFile::fake()->image('me.jpg', 200, 200)])
        ->assertRedirect();

    $path = $user->refresh()->photo_path;
    Storage::disk('local')->assertExists($path);

    $this->actingAs($mate)->get('/settings/account')
        ->assertInertia(fn (Assert $page) => $page
            ->where("staffPhotos.{$user->id}", $user->photoUrl())
            ->missing("staffPhotos.{$mate->id}")
            ->missing('auth.user.photo_path'));
    $this->get($user->photoUrl())->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
    $this->get("/staff-photos/{$mate->id}")->assertNotFound();
});

test('a new picture replaces the old one, and it can be removed', function () {
    $user = User::factory()->create();
    $this->actingAs($user);
    $this->post('/settings/account/photo', ['photo' => UploadedFile::fake()->image('a.jpg')]);
    $first = $user->refresh()->photo_path;
    $this->post('/settings/account/photo', ['photo' => UploadedFile::fake()->image('b.png')]);
    $second = $user->refresh()->photo_path;

    Storage::disk('local')->assertMissing($first)->assertExists($second);

    $this->delete('/settings/account/photo')->assertRedirect();
    Storage::disk('local')->assertMissing($second);
    expect($user->refresh()->photo_path)->toBeNull();
});

test('only pictures are taken, and only staff see them', function () {
    $user = User::factory()->create();
    $this->actingAs($user)
        ->post('/settings/account/photo', ['photo' => UploadedFile::fake()->create('a.pdf', 10, 'application/pdf')])
        ->assertSessionHasErrors('photo');
    $this->post('/settings/account/photo', ['photo' => UploadedFile::fake()->image('a.jpg')]);

    auth()->logout();
    $this->get("/staff-photos/{$user->id}")->assertRedirect('/login');
});

test('the picture goes when the account goes', function () {
    $user = User::factory()->create();
    $this->actingAs($user)->post('/settings/account/photo', ['photo' => UploadedFile::fake()->image('a.jpg')]);
    $path = $user->refresh()->photo_path;

    $user->removeAccount();

    Storage::disk('local')->assertMissing($path);
});
