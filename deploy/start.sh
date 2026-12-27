#!/bin/sh
# Gets the data folder ready, then runs the scheduler beside the web server.
set -e
cd /app

mkdir -p /data/storage/app/private /data/storage/app/public /data/storage/logs \
    /data/storage/framework/cache/data /data/storage/framework/sessions /data/storage/framework/views
[ -f "$DB_DATABASE" ] || touch "$DB_DATABASE"

# The key that encrypts sessions and saved passwords: made once and kept with the data it opens.
if [ -z "$APP_KEY" ]; then
    [ -s /data/app.key ] || (umask 077 && php artisan key:generate --show > /data/app.key)
    APP_KEY=$(cat /data/app.key)
    export APP_KEY
fi

php artisan migrate --force
php artisan optimize
[ "$DEMO_MODE" != "true" ] || php artisan demo:refresh

(while true; do php artisan schedule:run --quiet || true; sleep $((60 - $(date +%s) % 60)); done) &

exec frankenphp run --config /etc/frankenphp/Caddyfile
