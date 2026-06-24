#!/usr/bin/env bash
# Provision one EmDash site as a user Worker in the WfP dispatch namespace.
# Usage: provision-site.sh <site-script-name> <seed-sql-file>
# Env: EMDASH_DIST_DIR (prebuilt EmDash project dir), NAMESPACE, SESSION_KV_ID, MEDIA_BUCKET
set -euo pipefail

SITE="${1:?site name}"
SEED_SQL="${2:?seed sql file}"
DIST_DIR="${EMDASH_DIST_DIR:?set EMDASH_DIST_DIR}"
NAMESPACE="${NAMESPACE:-emdash-sites}"
SESSION_KV_ID="${SESSION_KV_ID:?set SESSION_KV_ID}"
MEDIA_BUCKET="${MEDIA_BUCKET:-my-emdash-media}"
DBNAME="${SITE}-db"

cd "$DIST_DIR"

echo "::1 ensure D1 ($DBNAME)"
DBID="$(npx wrangler d1 create "$DBNAME" 2>/dev/null | grep -oE '[0-9a-f-]{36}' | head -1 || true)"
if [ -z "$DBID" ]; then
  # already exists — look it up
  DBID="$(npx wrangler d1 info "$DBNAME" 2>/dev/null | grep -oE '[0-9a-f-]{36}' | head -1)"
fi
echo "   D1 id=$DBID"

echo "::2 patch built config"
export SITE DBID DBNAME SESSION_KV_ID MEDIA_BUCKET
node -e '
const fs=require("fs");const p="dist/server/wrangler.json";const c=JSON.parse(fs.readFileSync(p,"utf8"));
c.name=process.env.SITE;
for(const k of (c.kv_namespaces||[])) if(k.binding==="SESSION") k.id=process.env.SESSION_KV_ID;
for(const d of (c.d1_databases||[])) if(d.binding==="DB"){ d.database_id=process.env.DBID; d.database_name=process.env.DBNAME; }
for(const r of (c.r2_buckets||[])) if(r.binding==="MEDIA") r.bucket_name=process.env.MEDIA_BUCKET;
delete c.triggers;
fs.writeFileSync(p,JSON.stringify(c,null,2));
' 

echo "::3 deploy into namespace"
npx wrangler deploy -c dist/server/wrangler.json --dispatch-namespace "$NAMESPACE" >/dev/null

echo "::4 warm once to auto-migrate D1 schema"
for i in $(seq 1 10); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://wfp-dispatch.scott-buscemi.workers.dev/__s/${SITE}/_emdash/admin" || true)"
  [ "$code" = "302" ] || [ "$code" = "200" ] && break
  sleep 2
done

echo "::5 seed content into D1"
npx wrangler d1 execute "$DBNAME" --remote --file "$SEED_SQL" >/dev/null

echo "DONE site=$SITE db=$DBID"
