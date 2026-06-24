#!/usr/bin/env bash
# In-container provisioning: deploy one EmDash site into the WfP dispatch
# namespace (deploy-only; the EmDash bundle is pre-baked at /opt/emdash/dist).
# Usage: provision.sh <site-slug> <seed-sql-file>
# Env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, NAMESPACE, SESSION_KV_ID,
#      MEDIA_BUCKET, SITE_HOST_SUFFIX
set -euo pipefail

SITE="${1:?site slug}"
SEED_SQL="${2:?seed sql file}"
export NAMESPACE="${NAMESPACE:-emdash-sites}"
export SESSION_KV_ID="${SESSION_KV_ID:?set SESSION_KV_ID}"
export MEDIA_BUCKET="${MEDIA_BUCKET:-my-emdash-media}"
export DIST="/opt/emdash/dist"
export SITE
export DBNAME="${SITE}-db"
HOST_SUFFIX="${SITE_HOST_SUFFIX:-sites.scottwebsites.com}"
CFG="/tmp/${SITE}.wrangler.json"
export CFG

echo "::1 ensure D1 ${DBNAME}"
CREATE_OUT="$(wrangler d1 create "$DBNAME" 2>&1 || true)"
DBID="$(printf '%s' "$CREATE_OUT" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)"
if [ -z "$DBID" ]; then
  DBID="$(wrangler d1 info "$DBNAME" 2>&1 | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)"
fi
export DBID
[ -n "$DBID" ] || { echo "ERROR: could not resolve D1 id for $DBNAME"; exit 1; }
echo "   D1 id=$DBID"

echo "::2 build per-site config (absolute paths)"
node -e '
const fs=require("fs");
const c=JSON.parse(fs.readFileSync(process.env.DIST+"/server/wrangler.json","utf8"));
c.name=process.env.SITE;
c.main=process.env.DIST+"/server/entry.mjs";
c.assets={binding:"ASSETS",directory:process.env.DIST+"/client"};
c.kv_namespaces=(c.kv_namespaces||[]).map(k=>k.binding==="SESSION"?{...k,id:process.env.SESSION_KV_ID}:k);
c.d1_databases=(c.d1_databases||[]).map(d=>d.binding==="DB"?{...d,database_id:process.env.DBID,database_name:process.env.DBNAME}:d);
c.r2_buckets=(c.r2_buckets||[]).map(r=>r.binding==="MEDIA"?{...r,bucket_name:process.env.MEDIA_BUCKET}:r);
delete c.triggers;
fs.writeFileSync(process.env.CFG, JSON.stringify(c,null,2));
'

echo "::3 deploy into namespace ${NAMESPACE}"
wrangler deploy -c "$CFG" --dispatch-namespace "$NAMESPACE" >/dev/null

echo "::4 warm to auto-migrate D1 schema"
for i in $(seq 1 15); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://${SITE}.${HOST_SUFFIX}/_emdash/admin" || true)"
  { [ "$code" = "302" ] || [ "$code" = "200" ]; } && break
  sleep 2
done

echo "::5 seed content into D1"
wrangler d1 execute "$DBNAME" --remote --file "$SEED_SQL" >/dev/null

echo "PROVISIONED ${SITE} https://${SITE}.${HOST_SUFFIX}/"
