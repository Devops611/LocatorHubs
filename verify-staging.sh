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
# Replay an upgrade from populated legacy tables in a transaction-local schema.
{
    echo 'BEGIN; CREATE SCHEMA migration_probe; SET LOCAL search_path=migration_probe;'
    cat schema.sql
    echo "INSERT INTO organizations(name) VALUES('Legacy'); INSERT INTO members(org,email,password,role) VALUES(1,'legacy@example.invalid','disabled','operator'); INSERT INTO shifts(org,member,name,days,starts,ends) VALUES(1,1,'Night',ARRAY[6],'20:00','04:00');"
    cat fleet.sql fleet.sql
    echo "SELECT 1 / count(*) FROM shifts s JOIN members m ON (m.org,m.id)=(s.org,s.member) JOIN organizations o ON o.id=s.org WHERE s.id=1 AND m.id=1 AND o.id=1 AND m.is_active AND o.status='ACTIVE'; ROLLBACK;"
} | "${db[@]}" psql -Xq -v ON_ERROR_STOP=1 -U portal -d portal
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
snapshot="SELECT md5(coalesce(string_agg(item,',' ORDER BY item),'')) FROM
 (SELECT json_build_array('shift',id,org,member,preset,days,starts,ends)::text item FROM shifts
 UNION ALL SELECT json_build_array('member',id,org,is_active)::text FROM members
 UNION ALL SELECT json_build_array('org',id,status)::text FROM organizations
 UNION ALL SELECT json_build_array('license',id,org,member)::text FROM licenses
 UNION ALL SELECT json_build_array('device',id,license)::text FROM devices) relationships"
source_digest=$("${db[@]}" psql -At -U portal -d portal -c "$snapshot")
restored_digest=$("${db[@]}" psql -At -U portal -d "$restore_db" -c "$snapshot")
test "$source_digest" = "$restored_digest"
"${db[@]}" dropdb -U portal "$restore_db"
echo "Verified local TLS chain, database restoration and shift data checksum."
