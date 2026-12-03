#!/bin/sh
# Prepares the container on every start: keys, database schema, catalog, caches.
set -e
cd /var/www/html

# APP_KEY and JWT_SECRET: taken from the environment when set; otherwise generated once and kept
# in the storage volume, so they survive restarts and image updates. Back this file up — project
# data is encrypted with APP_KEY.
KEYS=storage/docker-keys.env
if [ -z "$APP_KEY" ] || [ -z "$JWT_SECRET" ]; then
    if [ ! -f "$KEYS" ]; then
        echo "netarchitect: generating APP_KEY and JWT_SECRET in $KEYS"
        {
            echo "APP_KEY=base64:$(head -c 32 /dev/urandom | base64 | tr -d '\n')"
            echo "JWT_SECRET=$(head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 64)"
        } > "$KEYS"
        chmod 600 "$KEYS"
    fi
    [ -z "$APP_KEY" ] && APP_KEY=$(sed -n 's/^APP_KEY=//p' "$KEYS") && export APP_KEY
    [ -z "$JWT_SECRET" ] && JWT_SECRET=$(sed -n 's/^JWT_SECRET=//p' "$KEYS") && export JWT_SECRET
fi

# Wait for the database, then create / update the schema.
tries=0
until php artisan migrate --force --no-interaction; do
    tries=$((tries + 1))
    if [ "$tries" -ge 20 ]; then
        echo "netarchitect: database not reachable, giving up" >&2
        exit 1
    fi
    echo "netarchitect: waiting for the database ($tries)..."
    sleep 3
done

# Product catalog and brands (safe to run again: existing rows are updated).
php artisan db:seed --force --no-interaction

php artisan config:cache
php artisan view:cache

chown -R www-data:www-data storage bootstrap/cache public/uploads

if [ "$(php artisan tinker --execute='echo App\Models\User::count();' 2>/dev/null | tail -n 1)" = "0" ]; then
    echo "netarchitect: no users yet. Create the first administrator with:"
    echo "  docker compose exec app php artisan netarchitect:user you@example.com --name=\"Your Name\" --admin"
fi

exec "$@"
