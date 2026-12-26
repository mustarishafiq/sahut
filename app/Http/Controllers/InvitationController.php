<?php

namespace App\Http\Controllers;

use App\Concerns\PasswordValidationRules;
use App\Concerns\ProfileValidationRules;
use App\Models\Invitation;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Someone opening their invite link, and making their account with it. */
class InvitationController extends Controller
{
    use PasswordValidationRules, ProfileValidationRules;

    public function show(string $token): Response
    {
        $invitation = Invitation::forToken($token);

        return Inertia::render('auth/invite', [
            'token' => $token,
            'email' => $invitation?->email,
            'role' => $invitation?->role,
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
        ]);
    }

    public function accept(Request $request, string $token): RedirectResponse
    {
        $data = $request->validate([
            'name' => $this->nameRules(),
            'password' => $this->passwordRules(),
        ]);

        $user = DB::transaction(function () use ($data, $token) {
            $invitation = Invitation::forToken($token, lock: true);

            if (! $invitation) {
                throw ValidationException::withMessages(['name' => __('This invite link has been used or has expired. Ask for a new one.')]);
            }

            Validator::make(['email' => $invitation->email], ['email' => $this->emailRules()])->validate();

            $user = new User(['name' => $data['name'], 'email' => $invitation->email, 'password' => $data['password']]);
            // Whoever sent the invitation vouches for the address.
            $user->forceFill(['role' => $invitation->role, 'email_verified_at' => now()])->save();
            $invitation->delete();

            return $user;
        });

        Auth::login($user);
        $request->session()->regenerate();

        return to_route('inbox');
    }
}
