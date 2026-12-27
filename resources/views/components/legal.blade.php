@props(['title', 'titleMs'])
@php
    // The reader's language, or the one asked for in the link: Meta gets English with ?lang=en.
    $lang = in_array(request('lang'), ['en', 'ms'], true) ? request('lang') : app()->getLocale();
    $malay = $lang === 'ms';
    $other = $malay ? 'en' : 'ms';
    $heading = $malay ? $titleMs : $title;
    $tabs = $malay
        ? ['legal.privacy' => 'Privasi', 'legal.terms' => 'Terma', 'legal.data-deletion' => 'Padam data']
        : ['legal.privacy' => 'Privacy', 'legal.terms' => 'Terms', 'legal.data-deletion' => 'Delete data'];
@endphp
@php($updated = \Illuminate\Support\Carbon::parse(config('legal.updated')))
{{-- Public pages, read by customers and by Meta: plain HTML, no JavaScript, no sign-in. --}}
<!DOCTYPE html>
<html lang="{{ $lang }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>{{ $heading }} - {{ config('legal.company') }}</title>
        <link rel="alternate" hreflang="en" href="{{ route(request()->route()->getName(), ['lang' => 'en']) }}">
        <link rel="alternate" hreflang="ms" href="{{ route(request()->route()->getName(), ['lang' => 'ms']) }}">
        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" href="/favicon.svg" type="image/svg+xml">
        @fonts
        @vite('resources/css/app.css')
    </head>
    <body class="bg-background font-sans text-foreground antialiased">
        <div class="mx-auto max-w-3xl px-4 py-8 sm:py-12">
            <header>
                <div class="flex items-center justify-between gap-4">
                    <p class="text-lg font-semibold tracking-tight">{{ config('legal.company') }}</p>
                    <a href="{{ route(request()->route()->getName(), ['lang' => $other]) }}" lang="{{ $other }}" class="inline-flex h-10 items-center text-[15px] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{{ $malay ? 'English' : 'Bahasa Melayu' }}</a>
                </div>
                <nav class="segment mt-4 w-full sm:w-96">
                    @foreach ($tabs as $name => $label)
                        <a href="{{ route($name, request()->only('lang')) }}" @if (request()->routeIs($name)) aria-current="page" @endif @class(['flex h-10 flex-1 items-center justify-center rounded-lg px-1 text-[15px] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground', 'bg-card !text-foreground shadow-[0_1px_2px_rgb(20_30_28/0.14)] dark:bg-foreground/10' => request()->routeIs($name)])>{{ $label }}</a>
                    @endforeach
                </nav>
            </header>

            <main class="mt-6 rounded-2xl border bg-card p-5 text-base leading-relaxed sm:p-10 [&_a]:text-primary [&_a]:underline [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
                <h1 class="text-[1.75rem] leading-tight font-semibold tracking-tight">{{ $heading }}</h1>
                <p class="text-[15px] text-muted-foreground">{{ $malay ? 'Kemas kini terakhir' : 'Last updated' }}: {{ $updated->locale($lang)->isoFormat('D MMMM YYYY') }}</p>
                {{ $malay ? $ms : $en }}
            </main>
        </div>
    </body>
</html>
