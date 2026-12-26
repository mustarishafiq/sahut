@props(['title', 'titleMs'])
@php($updated = \Illuminate\Support\Carbon::parse(config('legal.updated')))
{{-- Public pages, read by customers and by Meta: plain HTML, no JavaScript, no sign-in. --}}
<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>{{ $title }} - {{ config('legal.company') }}</title>
        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" href="/favicon.svg" type="image/svg+xml">
        @fonts
        @vite('resources/css/app.css')
    </head>
    <body class="bg-background font-sans text-foreground antialiased">
        <div class="mx-auto max-w-3xl px-4 py-8 sm:py-12">
            <header class="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
                <p class="font-semibold">{{ config('legal.company') }}</p>
                <nav class="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
                    @foreach (['legal.privacy' => 'Privacy', 'legal.terms' => 'Terms', 'legal.data-deletion' => 'Data deletion'] as $name => $label)
                        <a href="{{ route($name) }}" @class(['hover:text-foreground', 'font-medium text-foreground' => request()->routeIs($name)])>{{ $label }}</a>
                    @endforeach
                </nav>
            </header>

            <main>
            @foreach ([['en', $title, 'Last updated', $en], ['ms', $titleMs, 'Kemas kini terakhir', $ms]] as [$lang, $heading, $when, $body])
                <section id="{{ $lang }}" lang="{{ $lang }}" class="mb-6 rounded-2xl border bg-card p-6 text-[15px] leading-relaxed sm:p-10 [&_a]:text-primary [&_a]:underline [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
                    <h1 class="text-2xl font-semibold">{{ $heading }}</h1>
                    <p class="text-sm text-muted-foreground">
                        {{ $when }}: {{ $updated->locale($lang)->isoFormat('D MMMM YYYY') }} ·
                        @if ($lang === 'en')
                            <a href="#ms" lang="ms">Bahasa Malaysia</a>
                        @else
                            <a href="#en" lang="en">English</a>
                        @endif
                    </p>
                    {{ $body }}
                </section>
            @endforeach
            </main>
        </div>
    </body>
</html>
