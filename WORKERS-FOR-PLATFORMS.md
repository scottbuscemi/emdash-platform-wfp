# Workers for Platforms (WfP) — validated architecture

This branch moves per-customer EmDash sites from "a dev server in a container"
(the `main` demo) to the production-credible model: each site is a **user Worker
in a Workers for Platforms dispatch namespace**, served through a dynamic-dispatch
router. This is the literal product a hosting platform (WP Engine, Bluehost,
Pantheon) would white-label.

## Status: end-to-end proven (manual), automation in progress

What's been validated live in Scott Buscemi's account:

| Step | Result |
| --- | --- |
| EmDash **Cloudflare** template builds | ✅ (needs PR #1613 — JSX-comment fix) |
| Deploy built site into dispatch namespace `emdash-sites` | ✅ `wrangler deploy -c dist/server/wrangler.json --dispatch-namespace emdash-sites` |
| Bindings in a namespaced Worker (D1, R2, KV, Images, **Worker Loader**, Assets) | ✅ all resolve; Worker Loader works in WfP |
| D1 schema | ✅ **auto-migrated at runtime** on first request (no manual migrate step) |
| Seed content into remote D1 | ✅ via `wrangler d1 execute --remote --file` (FKs nulled / `PRAGMA defer_foreign_keys`) |
| Dynamic dispatch routing | ✅ `wfp-dispatch` Worker → `env.DISPATCHER.get(name).fetch()` |
| Public pages render with content | ✅ RSS items, `/posts` 200, post cards (works in prod — build fix) |

### Resources created during validation
- Dispatch namespace: `emdash-sites` (`d7b0239f-167b-45e1-a083-3abb219de7cb`)
- Dispatch router Worker: `wfp-dispatch` → `https://wfp-dispatch.scott-buscemi.workers.dev`
- Test site script in namespace: `wfp-emdash-site`
- Test D1: `wfp-test-site`, R2: `my-emdash-media`, KV (SESSION): `4d76ca29…`

## Key insight for automation
The EmDash Worker **bundle is identical for every site** — multitenancy is purely
per-site **bindings (D1/KV/R2) + data**. So we build EmDash **once**, then per new
site we only:
1. Create per-site D1 (+ KV; R2 can be shared with a key prefix).
2. Generate the AI seed → SQL → load into the new D1.
3. Deploy the prebuilt bundle into the namespace as script `<site>` with that
   site's bindings (no per-site build).
4. Route `<site>` via the dispatch Worker (subdomain in prod; path prefix on
   `*.workers.dev` for the demo).

This keeps provisioning fast (deploy-only, no build) — the same "skip the slow
step" spirit as the container snapshot.

## Production notes / open items
- **Routing:** prod uses wildcard `*.sites.<zone>` → dispatch router maps the
  subdomain label to the script name. On `workers.dev` (no wildcard subdomains)
  the demo can route by path (`/__s/<name>/…`) — but EmDash uses absolute paths,
  so a zone with wildcard DNS is needed for clean in-admin navigation.
- **Admin auth:** production EmDash admin uses passkeys (no dev-bypass). The WfP
  demo beat is "prompt → live public site at a URL," with the admin available for
  sign-up. (The `main` container demo keeps the instant dev-bypass admin landing.)
- **Seeding fidelity:** the validation nulled byline/revision FKs. The automated
  pipeline should seed the full relational set (bylines/revisions) or import a
  complete `emdash seed` SQLite snapshot with `PRAGMA defer_foreign_keys`.
- Requires the **Workers for Platforms** entitlement (Enterprise add-on).

## Update: prompt → live WfP site, automated (no per-site build)

Validated end-to-end with real AI content:
- `wfp/ai-to-sql.mjs` — prompt → Workers AI → EmDash D1 seed SQL (site title/tagline
  into `options`, posts into `ec_posts` as Portable Text). (Validation tool; the
  production version runs inside the control-panel Worker via `env.AI`.)
- `wfp/provision-site.sh` — deploy-only provisioning: ensure per-site D1 → deploy the
  prebuilt EmDash bundle into the namespace as `<site>` with that site's bindings →
  warm once to auto-migrate → load the seed SQL. ~deploy time, no build.

Live examples (path routing on workers.dev until DNS/cert are in place):
- https://wfp-dispatch.scott-buscemi.workers.dev/__s/vinyl-vault/rss.xml
  → "Vinyl Vault" + 3 AI posts (prompt: "a vintage vinyl record shop…")

## Blocked on credentials: clean routing
`*.sites.scottwebsites.com` needs (1) a proxied wildcard DNS record and (2) an ACM
advanced certificate. The wrangler OAuth token can do Workers/D1/KV/dispatch but
**not** Zone DNS:Edit or SSL cert packs. To finish clean per-site URLs, provide an
API token with `Zone:DNS:Edit` + `SSL and Certificates:Edit` on `scottwebsites.com`
(or add the wildcard record + order the ACM cert in the dashboard). The Worker route
itself can be attached via wrangler (`workers_routes` is authorized).

## Remaining integration
- Containerize provisioning (prebuilt EmDash `dist` + wrangler + API token) so the
  control-panel Worker can trigger it via the Sandbox SDK (Workers can't run wrangler).
- Swap the control panel's container-dev-server path for this WfP path; move AI→SQL
  into the Worker; route by subdomain once DNS/cert exist.

## Clean subdomain routing LIVE ✅
- ACM cert for `*.sites.scottwebsites.com` active; wildcard DNS + dispatch route in place.
- **https://vinyl-vault.sites.scottwebsites.com** serves the AI site over HTTPS
  (home 200, RSS posts, `/posts` 200, `/_astro/*` assets 200) — production-credible
  per-site URLs, no per-site build.

## Update: complete, branded small-business sites (not blog feeds)

Generated sites are now full marketing sites, not post lists:
- **Business homepage** (`wfp/deployer/template-overrides/index.astro`): hero
  (headline + CTA + image), intro, value-prop highlight cards, gallery,
  testimonials, a Visit section (hours/location), and a secondary "Latest news"
  strip. All data-driven from seeded `site:*` settings — no per-site build.
- **Per-site brand accent + color mode** (`template-overrides/Base.astro`):
  injects `--color-accent` from `getSiteSettings()` (settings return arbitrary
  `site:*` keys at runtime). Opinionated accent chosen by the AI per prompt.
- **Richer AI brief** (`src/ai.ts`): brand name, accent, hero copy, highlights,
  testimonials, hours/location, About page, categories, 3 news posts + image
  keywords. Emitted as a complete D1 seed (options, ec_pages, ec_posts with
  featured images, taxonomies, menu, footer widget).
- **Images**: royalty-free via loremflickr keyword URLs (no API key; fetched in
  the visitor's browser; deterministic per `lock`).

### Regenerating the deployer bundle
`wfp/deployer/build-bundle.sh` scaffolds the cloudflare/blog template, patches
the EmDashMedia bug (PR #1613), applies `template-overrides/`, and builds to
`wfp/deployer/emdash/dist`. **After rebuilding the bundle, bump `DEPLOYER` in
`src/index.ts` (deployer-vN -> vN+1)** so a fresh deployer container pulls the
new image (the warm one keeps the old image during async rollout), then
`npx wrangler deploy`.

Example live site: https://brewed-awakening-vho7.sites.scottwebsites.com
