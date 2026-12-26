<?php

use App\Models\Conversation;
use App\Models\Device;
use App\Models\Message;
use App\Models\Ticket;
use App\Models\TicketRule;
use App\Models\User;
use App\Services\Email\EmailFetcher;
use App\Services\Email\EmailMailbox;
use App\Services\Email\EmailParser;
use App\Services\Email\ImapMailbox;
use App\Services\GatewayException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\Mime\Email;

/** A mailbox in memory. */
class FakeMailbox implements EmailMailbox
{
    /** @var list<string> */
    public array $inbox = [];

    /** @var list<Email> */
    public array $sent = [];

    public ?string $fails = null;

    public function fetch(Device $device): iterable
    {
        if ($this->fails) {
            throw new GatewayException($this->fails);
        }
        foreach (array_slice($this->inbox, $device->sync_state['n'] ?? 0, preserve_keys: true) as $i => $raw) {
            yield ['raw' => $raw, 'state' => ['n' => $i + 1], 'key' => (string) $i, 'oversize' => false];
        }
    }

    public function send(Device $device, Email $email): void
    {
        $email->ensureValidity();
        $this->sent[] = $email;
    }

    public function check(Device $device): void {}
}

function mailbox(array $attrs = []): array
{
    $box = new FakeMailbox;
    app()->instance(ImapMailbox::class, $box);
    $rule = TicketRule::create(['name' => 'IT', 'enabled' => true, 'direct_enabled' => true, 'group_enabled' => false, 'keywords' => ['printer', 'rosak'], 'mention_aliases' => [], 'default_priority' => 'normal', 'auto_detect_type' => true, 'auto_detect_priority' => true]);
    $line = Device::create(['channel' => 'email', 'external_id' => 'it@company.test', 'name' => 'Helpdesk', 'color' => 'plum', 'status' => 'open', 'webhook_secret' => Str::random(40),
        'ticket_rule_id' => $rule->id, 'auto_ticket_enabled' => true, 'config' => ['provider' => 'imap', 'password' => 'HUSH'], ...$attrs]);

    return [$line, $box];
}

function eml(string $id, string $subject, string $body, array $headers = []): string
{
    $headers = ['From' => 'Farah Ali <farah@client.test>', 'To' => 'it@company.test', 'Subject' => $subject, 'Message-ID' => "<{$id}>", 'Date' => now()->toRfc2822String(), 'Content-Type' => 'text/plain; charset=utf-8', ...$headers];

    return collect($headers)->map(fn ($v, $k) => "{$k}: {$v}")->implode("\r\n")."\r\n\r\n".str_replace("\n", "\r\n", $body);
}

test('an email with a keyword opens a ticket named after its subject; one without does not', function () {
    [$line, $box] = mailbox();
    $box->inbox = [eml('a@client', 'Printer tingkat 3', 'Tolong tengok.'), eml('b@client', 'Lunch', 'Jom makan')];

    expect(app(EmailFetcher::class)->fetch($line))->toBe(2);

    expect(Conversation::count())->toBe(2);
    $t = Ticket::sole();
    expect($t->subject)->toBe('Printer tingkat 3')->and($t->conversation->email)->toBe('farah@client.test')->and($t->conversation->title)->toBe('Farah Ali');
    expect(app(EmailFetcher::class)->fetch($line->fresh()))->toBe(0);
});

test('replies join their thread, and quoted earlier text does not open tickets', function () {
    [$line, $box] = mailbox();
    $box->inbox = [
        eml('a@client', 'Soalan', 'Bila buka?'),
        eml('b@client', 'Re: Soalan', "Terima kasih.\n\nOn Mon, 21 Dec 2026 at 10:00, IT <it@company.test> wrote:\n> printer rosak", ['In-Reply-To' => '<a@client>', 'References' => '<a@client>']),
    ];
    app(EmailFetcher::class)->fetch($line);

    $c = Conversation::sole();
    $last = $c->messages()->latest('id')->first();
    expect($last->body)->toBe('Terima kasih.')->and($last->email['history'])->toContain('printer rosak')->and(Ticket::count())->toBe(0);
});

test('newsletters and out-of-office replies are shown but open no ticket', function () {
    [$line, $box] = mailbox();
    $box->inbox = [
        eml('n@news', 'Printer sale', 'printer', ['List-Unsubscribe' => '<https://x.test>']),
        eml('o@client', 'Automatic reply', 'printer', ['Auto-Submitted' => 'auto-replied']),
    ];
    app(EmailFetcher::class)->fetch($line);

    expect(Conversation::count())->toBe(2)->and(Ticket::count())->toBe(0);
});

test('a staff reply goes back in the thread to the sender with the others in copy', function () {
    [$line, $box] = mailbox();
    $box->inbox = [eml('a@client', 'Printer', 'Rosak', ['Cc' => 'boss@client.test, it@company.test', 'Reply-To' => 'farah.new@client.test'])];
    app(EmailFetcher::class)->fetch($line);
    $c = Conversation::sole();
    $user = User::factory()->create();

    $this->actingAs($user)->postJson("/conversations/{$c->id}/messages", ['text' => "Baik,\nkami datang."])->assertCreated();

    $mail = $box->sent[0];
    expect($mail->getTo()[0]->getAddress())->toBe('farah.new@client.test')
        ->and(collect($mail->getCc())->map->getAddress()->all())->toBe(['boss@client.test'])
        ->and($mail->getFrom()[0]->getAddress())->toBe('it@company.test')
        ->and($mail->getSubject())->toBe('Re: Printer')
        ->and($mail->getHeaders()->get('In-Reply-To')->getBodyAsString())->toBe('<a@client>')
        ->and($mail->getTextBody())->toContain('kami datang.')->toContain('> Rosak');
    expect(Ticket::sole()->first_response_at)->not->toBeNull();

    // Their answer to our reply stays in the chat, and our own copy is not taken in twice.
    $ours = $mail->getHeaders()->get('Message-ID')->getId();
    $box->inbox[] = eml('c@client', 'Re: Printer', 'Terima kasih', ['In-Reply-To' => "<{$ours}>"]);
    $box->inbox[] = $mail->toString();
    app(EmailFetcher::class)->fetch($line->fresh());
    expect(Conversation::count())->toBe(1)->and(Message::count())->toBe(3);
});

test('attachments are stored and a web page sent as a file only downloads', function () {
    Storage::fake('local');
    [$line, $box] = mailbox();
    $box->inbox = [(new Email)->from('farah@client.test')->to('it@company.test')->subject('Fail')->html('<style>x{}</style><p>Lihat <b>ini</b></p><script>alert(1)</script>')
        ->attach('<script>alert(1)</script>', 'page.html', 'text/html')->attach('PDF', 'invoice.pdf', 'application/pdf')->toString()];
    app(EmailFetcher::class)->fetch($line);

    [$text, $html, $pdf] = Message::orderBy('id')->get();
    expect($text->body)->toBe('Lihat ini')->and(Conversation::sole()->unread_count)->toBe(1);
    $this->actingAs(User::factory()->create());
    expect($this->get("/media/{$html->id}")->assertOk()->headers->get('Content-Disposition'))->toStartWith('attachment');
    expect($this->get("/media/{$pdf->id}")->assertOk()->headers->get('Content-Disposition'))->toStartWith('inline');
});

test('a mailbox that cannot be read says why, and recovers', function () {
    [$line, $box] = mailbox();
    $box->fails = 'The mail server refused the sign-in.';
    app(EmailFetcher::class)->fetchAll();
    expect($line->fresh()->status)->toBe('error')->and($line->fresh()->last_error)->toBe('The mail server refused the sign-in.');

    $box->fails = null;
    app(EmailFetcher::class)->fetchAll();
    expect($line->fresh()->status)->toBe('open')->and($line->fresh()->last_error)->toBeNull();
});

test('one email that cannot be brought in is tried again, then passed over', function () {
    [$line, $box] = mailbox();
    $box->inbox = [eml('bad@client', 'Bad', 'x'), eml('good@client', 'Good', 'y')];
    $this->partialMock(EmailParser::class, fn ($m) => $m->shouldReceive('parse')->andReturnUsing(
        fn ($raw) => str_contains($raw, 'bad@client') ? throw new RuntimeException('broken') : (new EmailParser)->parse($raw)));

    app(EmailFetcher::class)->fetchAll();
    app(EmailFetcher::class)->fetchAll();
    expect(Conversation::count())->toBe(0);
    app(EmailFetcher::class)->fetchAll();
    expect(Conversation::sole()->subject)->toBe('Good');
});

test('the person who wrote has details and tickets kept by email address, and no password reaches a page', function () {
    [$line, $box] = mailbox();
    $box->inbox = [eml('a@client', 'Printer', 'Rosak'), eml('b@client', 'Lain', 'Hai')];
    app(EmailFetcher::class)->fetch($line);
    $this->actingAs(User::factory()->create());
    [$a, $b] = Conversation::orderBy('id')->get();

    $this->put("/conversations/{$a->id}/requester", ['name' => 'Farah', 'company' => 'Kedai Maju'])->assertRedirect();
    $this->get("/inbox/{$b->id}")->assertOk()->assertDontSee('HUSH')
        ->assertInertia(fn ($p) => $p->where('active.requester.profile.company', 'Kedai Maju')->where('active.requester.ticket_count', 1)->where('active.reply_to.to', 'farah@client.test')->where('active.messages.0.email.subject', 'Lain'));
    $this->get('/settings/lines')->assertOk()->assertDontSee('HUSH');
});

test('a saved password is not sent to a different server', function () {
    [$line] = mailbox(['config' => ['provider' => 'imap', 'password' => 'HUSH', 'username' => 'it@company.test', 'imap_host' => 'mail.company.test', 'imap_port' => 993, 'smtp_host' => 'mail.company.test', 'smtp_port' => 465]]);
    $form = ['provider' => 'imap', 'external_id' => 'it@company.test', 'imap_host' => 'mail.company.test', 'imap_port' => 993, 'smtp_host' => 'mail.company.test', 'smtp_port' => 465];
    $this->actingAs(User::factory()->create());

    $this->put("/lines/{$line->id}/connection", [...$form, 'imap_host' => 'mail.other.test'])->assertSessionHasErrors('password');
    $this->put("/lines/{$line->id}/connection", $form)->assertSessionHasNoErrors();
    expect($line->fresh()->config['password'])->toBe('HUSH');
});

test('Microsoft 365 is read and answered through Graph', function () {
    [$line] = mailbox(['config' => ['provider' => 'microsoft', 'tenant_id' => 't', 'client_id' => 'c', 'client_secret' => 's']]);
    Http::fake([
        'login.microsoftonline.com/*' => Http::response(['access_token' => 'GRAPH']),
        '*/messages/M1/*' => Http::response(eml('a@client', 'Printer', 'Rosak')),
        '*/mailFolders/inbox/messages*' => Http::response(['value' => [['id' => 'M1', 'receivedDateTime' => '2026-12-24T01:00:00Z']]]),
        '*/sendMail' => Http::response(null, 202),
    ]);

    expect(app(EmailFetcher::class)->fetch($line))->toBe(0); // the first run only marks where to start
    expect(app(EmailFetcher::class)->fetch($line->fresh()))->toBe(1);
    $line->refresh()->update(['sync_state' => ['since' => '2026-12-24T01:00:00Z', 'seen' => ['M1']]]);
    expect(app(EmailFetcher::class)->fetch($line->fresh()))->toBe(0);

    $this->actingAs(User::factory()->create())->postJson('/conversations/'.Conversation::sole()->id.'/messages', ['text' => 'Ok'])->assertCreated();
    Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/sendMail') && str_contains((string) base64_decode($r->body()), 'In-Reply-To: <a@client>'));
});

test('the API gives no email address and refuses to send a phone message from a mailbox', function () {
    [$line, $box] = mailbox();
    $box->inbox = [eml('a@client', 'Printer', 'Rosak')];
    app(EmailFetcher::class)->fetch($line);
    $token = User::factory()->create()->createToken('t')->plainTextToken;

    $res = $this->withToken($token)->getJson('/api/mcp/v1/conversations')->assertOk()->assertJsonPath('data.0.subject', 'Printer')->assertJsonPath('data.0.channel', 'email');
    expect($res->getContent())->not->toContain('farah@client.test');
    $this->withToken($token)->postJson("/api/mcp/v1/lines/{$line->id}/messages", ['to' => '60123456789', 'text' => 'x'])->assertStatus(422);
});

test('an HTML email keeps its paragraphs and lists as plain text', function (string $html, string $text) {
    expect((new EmailParser)->parse((new Email)->from('a@b.test')->to('it@company.test')->html($html)->toString())['text'])->toBe($text);
})->with([
    'paragraphs and a list' => ['<p>Salam,</p> <p>Ada <b>error</b>.</p><ul> <li>Pagi</li> <li>Semua staf</li> </ul><p>Terima kasih,<br>Farah</p>', "Salam,\n\nAda error.\n\n• Pagi\n• Semua staf\n\nTerima kasih,\nFarah"],
    'Gmail' => ['<div dir="ltr"><div>Hi</div><div><br></div><div>Satu</div><div>Dua</div></div>', "Hi\n\nSatu\nDua"],
    'Outlook' => ['<div><p class="MsoNormal">Hi,<o:p></o:p></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Satu</p><p class="MsoNormal">Dua</p></div>', "Hi,\n\nSatu\nDua"],
]);
