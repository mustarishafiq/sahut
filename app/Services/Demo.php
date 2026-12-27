<?php

namespace App\Services;

use App\Enums\Role;
use App\Models\Requester;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * The public demo (DEMO_MODE). A model shop is made afresh every ten minutes, so its chats are always from today;
 * each visitor works in a copy of it, a folder with its own database, that nobody else sees.
 */
class Demo
{
    public const COOKIE = 'demo_shop';

    private const DATABASE = 'shop.sqlite';

    public static function on(): bool
    {
        return (bool) config('demo.enabled');
    }

    /** Make a new model shop, then clear away old models and copies. Run by the scheduler. */
    public function refresh(): void
    {
        $building = $this->folder('building-'.Str::random(8));
        File::ensureDirectoryExists($building);
        File::put($building.'/'.self::DATABASE, '');
        $before = [config('database.default'), config('filesystems.disks.local.root')];

        try {
            $this->open($building);
            Artisan::call('migrate', ['--force' => true]);
            $this->furnish();
            DB::statement('vacuum');
        } finally {
            DB::disconnect('demo');
            $this->switchTo(...$before);
        }

        File::ensureDirectoryExists($this->folder('models'));
        // Named by time, so the newest sorts last; a rename is never seen half done.
        File::moveDirectory($building, $this->folder('models/'.now()->format('Ymd-His-u')));

        $this->tidy();
    }

    /** A copy for a new visitor. */
    public function create(): string
    {
        $model = $this->models()[0] ?? null;
        if (! $model) {
            $this->refresh();
            $model = $this->models()[0] ?? throw new RuntimeException('The demo shop could not be made.');
        }

        $this->keepUnder((int) config('demo.most') - 1);
        $id = (string) Str::uuid();
        File::copyDirectory($model, $this->folder("shops/{$id}"));
        touch($this->folder("shops/{$id}/opened"));

        return $id;
    }

    /** Work in this visitor's copy for the rest of the request; false when it is gone. */
    public function enter(?string $id): bool
    {
        if (! $id || ! Str::isUuid($id) || ! File::exists($this->folder("shops/{$id}/".self::DATABASE))) {
            return false;
        }
        $this->open($this->folder("shops/{$id}"));

        return true;
    }

    public function forget(string $id): void
    {
        if (Str::isUuid($id)) {
            File::deleteDirectory($this->folder("shops/{$id}"));
        }
    }

    /**
     * While the visitor looks on, the shop goes on: called with every refresh of an open page.
     * Customers they answered write back within seconds; the rest of the shop moves every $pause seconds.
     */
    public function live(string $id, DemoShop $shop, User $visitor, int $pause): void
    {
        if (! $this->due($id, 'answers', 5)) {
            return;
        }

        // A page left open all afternoon should not fill the disk.
        $lively = File::lastModified($this->folder("shops/{$id}/opened")) > time() - 45 * 60 && $this->due($id, 'chatter', $pause);
        $shop->step($visitor, $lively);
    }

    /** Whether this long has passed since it was last so. */
    private function due(string $id, string $clock, int $seconds): bool
    {
        $file = $this->folder("shops/{$id}/{$clock}");
        clearstatcache();
        if (File::exists($file) && File::lastModified($file) > time() - $seconds) {
            return false;
        }

        return touch($file);
    }

    private function furnish(): void
    {
        $owner = User::forceCreate([
            'name' => 'Amir Hamzah', 'email' => 'amir@demo.invalid', 'password' => Str::random(40),
            'role' => Role::Owner, 'email_verified_at' => now(), 'photo_path' => $this->picture('amir', 'staff'),
        ]);

        (new DemoSeeder)->run();

        User::where('email', 'aina@demo.invalid')->first()?->forceFill(['photo_path' => $this->picture('aina', 'staff')])->save();
        foreach (['60172233445' => 'hafiz', '60198765401' => 'aisyah', '60100000012' => 'motor'] as $phone => $picture) {
            Requester::updateOrCreate(['phone' => (string) $phone], ['photo_path' => $this->picture($picture, 'customers'), 'updated_by' => $owner->id]);
        }
    }

    private function picture(string $name, string $folder): string
    {
        Storage::disk('local')->put("{$folder}/{$name}.jpg", File::get(database_path("demo/{$name}.jpg")));

        return "{$folder}/{$name}.jpg";
    }

    /** Use this folder's database and files instead of the app's own. */
    private function open(string $folder): void
    {
        config(['database.connections.demo' => [...config('database.connections.sqlite'), 'url' => null, 'database' => $folder.'/'.self::DATABASE, 'journal_mode' => null]]);
        DB::purge('demo');
        $this->switchTo('demo', $folder.'/files');
    }

    private function switchTo(string $connection, string $files): void
    {
        config(['database.default' => $connection, 'filesystems.disks.local.root' => $files]);
        Storage::forgetDisk('local');
    }

    private function tidy(): void
    {
        // The one before is kept too: somebody may be copying it now.
        foreach (array_slice($this->models(), 2) as $old) {
            File::deleteDirectory($old);
        }
        foreach (File::glob($this->folder('building-*')) as $stuck) {
            if (File::lastModified($stuck) < time() - 600) {
                File::deleteDirectory($stuck);
            }
        }
        foreach ($this->shops() as $shop => $opened) {
            if ($opened < time() - (int) config('demo.hours') * 3600) {
                File::deleteDirectory($shop);
            }
        }
    }

    private function keepUnder(int $most): void
    {
        $shops = $this->shops();
        foreach (array_keys(array_slice($shops, 0, max(0, count($shops) - $most), true)) as $shop) {
            File::deleteDirectory($shop);
        }
    }

    /** @return list<string> newest first */
    private function models(): array
    {
        $models = File::glob($this->folder('models/*'));
        rsort($models);

        return $models;
    }

    /** @return array<string, int> folder => when it was opened, oldest first */
    private function shops(): array
    {
        $shops = [];
        foreach (File::glob($this->folder('shops/*')) as $shop) {
            $shops[$shop] = (int) @filemtime($shop.'/opened');
        }
        asort($shops);

        return $shops;
    }

    private function folder(string $name): string
    {
        return rtrim((string) config('demo.path'), '/').'/'.$name;
    }
}
