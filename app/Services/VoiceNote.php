<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\ExecutableFinder;
use Symfony\Component\Process\Process;
use Throwable;

/**
 * A voice note recorded in the browser (WebM or MP4, depending on the browser) made into what WhatsApp
 * plays as a voice note: Ogg with Opus, mono. Needs ffmpeg on the server (FFMPEG_PATH); see System check.
 */
class VoiceNote
{
    public const MIME = 'audio/ogg; codecs=opus';

    /** The ffmpeg to run, or null when this server has none (or cannot start programs). */
    public static function ffmpeg(): ?string
    {
        if (! function_exists('proc_open')) {
            return null;
        }

        $path = (string) config('services.ffmpeg.path', 'ffmpeg');

        if (str_contains($path, DIRECTORY_SEPARATOR)) {
            return is_executable($path) ? $path : null;
        }

        return (new ExecutableFinder)->find($path, null, ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']);
    }

    /** Whether the file is already Ogg Opus, so WhatsApp can play it as it is (Firefox records this). */
    public static function isOpus(string $mime): bool
    {
        return str_starts_with(strtolower($mime), 'audio/ogg');
    }

    /** The recording as Ogg Opus bytes, or null when it could not be converted. */
    public function toOpus(string $file): ?string
    {
        $ffmpeg = self::ffmpeg();
        if (! $ffmpeg) {
            return null;
        }

        $out = tempnam(sys_get_temp_dir(), 'voice').'.ogg';

        try {
            $process = new Process([$ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-i', $file, '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', $out]);
            $process->setTimeout(60)->run();

            if (! $process->isSuccessful() || ! is_file($out) || filesize($out) === 0) {
                Log::warning('Voice note could not be converted', ['error' => trim($process->getErrorOutput())]);

                return null;
            }

            return (string) file_get_contents($out);
        } catch (Throwable $e) {
            Log::warning('Voice note could not be converted', ['error' => $e->getMessage()]);

            return null;
        } finally {
            @unlink($out);
            @unlink(substr($out, 0, -4));
        }
    }
}
