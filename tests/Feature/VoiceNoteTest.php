<?php

use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\VoiceNote;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

beforeEach(function () {
    Storage::fake('local');
    Http::fake(['*/sessions/*/send' => Http::response(['ok' => true, 'id' => 'VN1', 'key' => ['id' => 'VN1'], 'timestamp' => now()->timestamp])]);
    deliver(line(), incoming(['text' => 'Boleh call?']))->assertOk();
    $this->conversation = Conversation::first();
});

function sendVoice(UploadedFile $file, string $text = '')
{
    return test()->actingAs(User::factory()->create())
        ->post('/conversations/'.test()->conversation->id.'/messages', ['text' => $text, 'file' => $file, 'voice' => '1'], ['Accept' => 'application/json']);
}

test('a recording in Ogg Opus goes out as a voice note, without a caption', function () {
    sendVoice(UploadedFile::fake()->createWithContent('voice.ogg', 'OggS fake opus'), 'ignored')->assertCreated();

    Http::assertSent(fn (Request $r) => $r['mediaType'] === 'audio' && $r['ptt'] === true
        && $r['media']['mimetype'] === VoiceNote::MIME && ! isset($r['caption']));
    $message = Message::where('wa_id', 'VN1')->first();
    expect($message->type)->toBe('audio')->and($message->body)->toBeNull()
        ->and($message->media_mime)->toBe(VoiceNote::MIME);
    Storage::disk('local')->assertExists($message->media_path);
});

test('without ffmpeg a WebM recording still goes out, as an audio file', function () {
    config(['services.ffmpeg.path' => '/nowhere/ffmpeg']);

    sendVoice(UploadedFile::fake()->createWithContent('voice.webm', 'webm bytes')->mimeType('audio/webm'))->assertCreated();

    Http::assertSent(fn (Request $r) => $r['mediaType'] === 'audio' && ! isset($r['ptt']));
});

test('with ffmpeg a WebM recording is turned into Ogg Opus', function () {
    $ffmpeg = VoiceNote::ffmpeg();
    if (! $ffmpeg) {
        $this->markTestSkipped('ffmpeg is not installed here.');
    }
    $webm = tempnam(sys_get_temp_dir(), 'rec').'.webm';
    (new Process([$ffmpeg, '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:a', 'libopus', $webm]))->mustRun();

    sendVoice(new UploadedFile($webm, 'Voice note.webm', 'audio/webm', null, true))->assertCreated();

    Http::assertSent(fn (Request $r) => $r['ptt'] === true && str_starts_with(base64_decode($r['media']['base64']), 'OggS'));
    expect(Message::where('wa_id', 'VN1')->first()->media_path)->toEndWith('.ogg');
    @unlink($webm);
});

test('a file attached as usual is not made a voice note', function () {
    $this->actingAs(User::factory()->create())
        ->post("/conversations/{$this->conversation->id}/messages", ['text' => 'lagu', 'file' => UploadedFile::fake()->createWithContent('song.ogg', 'OggS')], ['Accept' => 'application/json'])
        ->assertCreated();

    Http::assertSent(fn (Request $r) => $r['mediaType'] === 'audio' && ! isset($r['ptt']) && $r['caption'] === 'lagu');
});
