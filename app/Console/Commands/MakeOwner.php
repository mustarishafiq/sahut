<?php

namespace App\Console\Commands;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

/** The first account on a new server, or a way back in when no owner is left. */
class MakeOwner extends Command
{
    protected $signature = 'sahut:owner {email}';

    protected $description = 'Make an owner account, or make an existing account an owner';

    public function handle(): int
    {
        $email = Str::lower(trim((string) $this->argument('email')));
        $user = User::firstWhere('email', $email);

        if (! $user) {
            $name = $this->ask('Name');
            $password = $this->secret('Password');
            $check = Validator::make(compact('email', 'name', 'password'), [
                'email' => ['required', 'email', 'max:255'],
                'name' => ['required', 'string', 'max:255'],
                'password' => ['required', 'string', Password::default()],
            ]);

            if ($check->fails()) {
                foreach ($check->errors()->all() as $error) {
                    $this->error($error);
                }

                return self::FAILURE;
            }
            $user = new User(compact('email', 'name', 'password'));
            $user->forceFill(['email_verified_at' => now()]);
        }

        $user->forceFill(['role' => Role::Owner])->save();
        $this->info("{$user->email} is an owner. Sign in at ".route('login'));

        return self::SUCCESS;
    }
}
