#!/usr/bin/env bash
set -euo pipefail
export COMPOSE_PROJECT_NAME=anydoor_readiness
export PORTAL_DOMAIN=localhost:8443
export DB_PASSWORD=ephemeral-staging-only
dc=(docker compose -f compose.yaml -f compose.staging.yaml)
"${dc[@]}" up --build -d --wait web proxy
"${dc[@]}" cp test_portal.py web:/tmp/test_portal.py
"${dc[@]}" exec -T -e PYTHONPATH=/app web python /tmp/test_portal.py
work=$(mktemp -d)
trap 'rm -f "$work/root.crt" "$work/portal.dump"; rmdir "$work"' EXIT
"${dc[@]}" cp proxy:/data/caddy/pki/authorities/local/root.crt "$work/root.crt"
curl --fail --silent --show-error --retry 5 --cacert "$work/root.crt" -D - https://localhost:8443/api/health
restore_db="restore_check_$(date +%s)"
db=("${dc[@]}" exec -T db)
"${db[@]}" psql -X -v ON_ERROR_STOP=1 -U portal -d portal <<'SQL'
BEGIN;
INSERT INTO organizations(name) VALUES('Restore rehearsal') ON CONFLICT(name) DO NOTHING;
INSERT INTO shifts(org,name,days,starts,ends)
SELECT id,'Backup verification',ARRAY[6],'20:00','04:00' FROM organizations o
WHERE name='Restore rehearsal' AND NOT EXISTS(SELECT 1 FROM shifts WHERE org=o.id);
COMMIT;
SQL
"${db[@]}" pg_dump -U portal -Fc portal > "$work/portal.dump"
"${db[@]}" createdb -U portal "$restore_db"
"${db[@]}" pg_restore --exit-on-error --single-transaction -U portal -d "$restore_db" < "$work/portal.dump"
snapshot="SELECT md5(coalesce(string_agg(row_to_json(s)::text,',' ORDER BY id),'')) FROM shifts s"
source_digest=$("${db[@]}" psql -At -U portal -d portal -c "$snapshot")
restored_digest=$("${db[@]}" psql -At -U portal -d "$restore_db" -c "$snapshot")
test "$source_digest" = "$restored_digest"
"${db[@]}" dropdb -U portal "$restore_db"
echo "Verified local TLS chain, database restoration and shift data checksum."
