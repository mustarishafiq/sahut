# Sahut in one container: the web server (FrankenPHP, plain http on 8080) and the scheduler.
# Everything it must keep is in /data. Use it through compose.yaml; see DEPLOY.md.

FROM node:22-slim AS node
FROM composer:2 AS composer

FROM dunglas/frankenphp:1-php8.4 AS base
RUN install-php-extensions gd intl opcache pcntl zip \
    && apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY --from=composer /usr/bin/composer /usr/bin/composer
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
COPY . .
RUN composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader \
    && npm ci --no-audit --no-fund \
    && VITE_APP_NAME=Sahut npm run build \
    && rm -rf node_modules bootstrap/cache/*.php storage/logs/*

FROM base
COPY deploy/php.ini /usr/local/etc/php/conf.d/zz-sahut.ini
COPY deploy/start.sh /usr/local/bin/sahut-start
COPY --from=build /app /app
RUN chmod +x /usr/local/bin/sahut-start \
    && mkdir -p /data \
    && chown -R www-data:www-data /data /app/storage /app/bootstrap/cache /config/caddy /data/caddy 2>/dev/null || true
ENV APP_ENV=production APP_DEBUG=false APP_NAME=Sahut LOG_CHANNEL=stderr LOG_LEVEL=warning \
    DB_CONNECTION=sqlite DB_DATABASE=/data/sahut.sqlite DB_JOURNAL_MODE=wal \
    LARAVEL_STORAGE_PATH=/data/storage DEMO_PATH=/data/demo SERVER_NAME=:8080
USER www-data
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD curl -fsS http://127.0.0.1:8080/up > /dev/null || exit 1
ENTRYPOINT ["sahut-start"]
