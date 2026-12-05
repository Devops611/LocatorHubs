#!/usr/bin/env bash
# Exercise dependency failures only in the dedicated loopback staging project.
set -euo pipefail
export PORTAL_DOMAIN=localhost:8443 DB_PASSWORD=ephemeral-staging-only
dc=(docker compose -p anydoor_readiness -f compose.yaml -f compose.staging.yaml)
work=$(mktemp -d)
paused=
cleanup() {
    if [[ -n "$paused" ]]; then "${dc[@]}" unpause "$paused"; fi
    rm -f "$work/root.crt"
    rmdir "$work"
}
trap cleanup EXIT
"${dc[@]}" cp proxy:/data/caddy/pki/authorities/local/root.crt "$work/root.crt"
health() {
    curl -sS --max-time 12 --cacert "$work/root.crt" -o /dev/null -w '%{http_code}' https://localhost:8443/api/health
}
for service in cache db; do
    test "$(health)" = 200
    paused=$service
    "${dc[@]}" pause "$service"
    status=$(health)
    echo "$service paused: HTTP $status"
    test "$status" = 503
    "${dc[@]}" unpause "$service"
    paused=
    status=$(health)
    echo "$service recovered: HTTP $status"
    test "$status" = 200
done
