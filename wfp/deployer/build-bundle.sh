#!/usr/bin/env bash
# Regenerate the pre-baked EmDash bundle used by the deployer image.
#
# The WfP model deploys this one bundle for every site (multitenancy = per-site
# bindings + data). This script scaffolds the Cloudflare EmDash blog template,
# applies our two changes, and builds it to wfp/deployer/emdash/dist:
#   1. Patch the upstream Astro-7 compiler bug (emdash-cms/emdash#1613) — remove
#      once that fix ships in a published emdash release.
#   2. Apply template-overrides/ — a data-driven business/marketing homepage and
#      brand-accent injection (both read seeded site:* settings, no per-site build).
#
# After running this, bump DEPLOYER in src/index.ts (e.g. deployer-vN -> vN+1) so
# a fresh deployer container pulls the new image, then `npx wrangler deploy`.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
echo "Scaffolding EmDash (cloudflare/blog) in $WORK ..."
cd "$WORK"
npm create emdash@latest site -- --template blog --platform cloudflare --pm npm --yes
cd site

echo "Patching EmDashMedia (upstream Astro-7 compiler bug, PR #1613) ..."
sed -i.bak '/Custom component embeds (Mux/d; /show a placeholder - full implementation TBD/d' \
	node_modules/emdash/src/components/EmDashMedia.astro || true

echo "Applying template overrides ..."
cp "$HERE/template-overrides/Base.astro" src/layouts/Base.astro
cp "$HERE/template-overrides/index.astro" src/pages/index.astro
cp "$HERE/template-overrides/astro.config.mjs" astro.config.mjs
cp "$HERE/template-overrides/themes.css" src/styles/themes.css

echo "Building ..."
npm run build

rm -rf "$HERE/emdash/dist"
mkdir -p "$HERE/emdash"
cp -a dist "$HERE/emdash/dist"
# Drop the local dev secrets file the Cloudflare adapter emits (not used at deploy).
rm -f "$HERE/emdash/dist/server/.dev.vars"
echo "Done -> $HERE/emdash/dist"
