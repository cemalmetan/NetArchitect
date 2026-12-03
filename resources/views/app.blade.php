<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ config('app.name', 'NetArchitect') }}</title>
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">

    {{-- The whole UI is written in React under resources/js; the entry point is main.tsx. --}}
    @viteReactRefresh
    @vite('resources/js/main.tsx')
</head>
<body>
    <div id="root"></div>
</body>
</html>
