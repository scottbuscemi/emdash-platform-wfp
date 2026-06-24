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
