# EmDash Platform Demo

A demo of an **agent-native hosting experience** — the kind of product a hosting
platform (WP Engine, Bluehost, Pantheon) could build on top of EmDash instead of
shipping a plain "Install EmDash" button.

The pitch: a customer logs into their hosting control panel, clicks **"New
website"**, describes it in plain language, and seconds later lands inside a
**real, live EmDash CMS** — schema, admin, and AI-generated content included.
Think Lovable/Replit, but for sites your customers actually own and host.

## Two implementations

This repo contains two deployments of the same control-panel experience:

1. **Workers for Platforms (production-credible)** — each customer site is a real
   **user Worker in a dispatch namespace** with its own **D1** database, served at
   `https://<site>.sites.scottwebsites.com`. Deploy-only provisioning (no per-site
   build). **This is the recommended architecture** and what a hosting platform
   would ship. See **[WORKERS-FOR-PLATFORMS.md](./WORKERS-FOR-PLATFORMS.md)**.
   - Live: https://emdash-platform-wfp.scott-buscemi.workers.dev
   - Example generated site: https://mile-high-brews-211m.sites.scottwebsites.com
   - Requires the EmDash build fix in [emdash-cms/emdash#1613](https://github.com/emdash-cms/emdash/pull/1613).

2. **Containers / Sandbox SDK (earlier prototype)** — each site is a live `astro dev`
   EmDash instance in a Cloudflare Sandbox, exposed via a quick tunnel, landing in
   the admin via dev-bypass. Faster to stand up, but a dev server per site and the
   public pages don't render (pre-fix). Documented below.
   - Live: https://emdash-platform-demo.scott-buscemi.workers.dev

---

## How it works

```
Browser ──▶ Worker (control panel + API)
                │
                ├─ KV: customers, sites, cached AI seeds
                ├─ Workers AI: prompt → site name + posts (Llama 3.3 70B)
                └─ Sandbox (Durable Object + Container), one per site
                       │  pre-built EmDash + node_modules baked into the image
                       │  (the "snapshot" — no npm install at request time)
                       ├─ prepare: hard-link the snapshot into /workspace/<id>
                       ├─ emdash seed: import AI content into SQLite
                       ├─ npm run dev: Astro/EmDash dev server on :4321
                       └─ quick tunnel: *.trycloudflare.com public URL
```

When a site is ready the user is sent to the tunnel's
`/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin` URL, which signs them
straight into the EmDash admin — no passkey/auth setup needed.

### Why it's fast (the "snapshot")
The Docker image **bakes in a fully-installed EmDash project** (`npm ci` runs at
build time). Creating a new site never runs `npm install`; it just hard-links the
prepared `node_modules` (instant) and applies an AI-generated seed. This is the
performance idea you asked about — and it maps cleanly onto the Sandbox SDK's
`createBackup()`/`restoreBackup()` snapshot API for an even faster future version.

### Resilience
Provisioning is a **poll-driven reconciler**, not a long background task (those
get evicted). Each status poll ensures the site is running and **rebuilds it from
the snapshot if its container was wiped** (eviction/restart). The AI seed is
cached in KV so the site name and content stay stable across rebuilds.

---

## Demo script (≈90 seconds)

1. Open the live URL. Sign in with **any email** (e.g. `you@wpengine.com`). Each
   email is its own isolated workspace.
2. The control panel shows the customer's sites. Pre-populated **WordPress**
   listings sit at the bottom so it feels like a real, lived-in account.
3. Click **"+ New website"**, type a prompt (or click an example chip), e.g.
   *"A vintage vinyl record shop with reviews and new arrivals."*
4. Watch it provision (snapshot restore → Workers AI → boot → public URL). The
   card shows live progress.
5. It appears at the top of the list as a **Live** EmDash site with an
   AI-generated name (e.g. *"Vinyl Vault"*). Click **"Open admin →"**.
6. You're now inside a real EmDash admin, signed in, with **AI-generated posts**
   already in the content list — ready to edit, publish, or hand to an agent.

> Tip: use a fresh email for the cleanest first impression. Provisioning a brand
> new site takes ~15–40s; a second site for the same customer is faster.

---

## Known limitations (demo-stage)

- **Public site pages 500.** `emdash@0.22.0`'s `EmDashMedia.astro` fails to
  compile on Astro 7, which breaks the public-facing pages (home/posts/search).
  The **admin works fine** and is the star of the demo. Fix later by pinning a
  known-good EmDash version. The admin is the agent-native surface anyway.
- **Quick-tunnel URLs change on container restart** and aren't meant for
  production. For a stable product, switch to **named tunnels** (`tunnels.get(port,
  { name })`) on a real zone, or front sites with their own Workers route.
- **No real auth.** Email is an identity key only — by design for the demo.
- **Build requires a working Docker daemon.** This repo was built behind
  Cloudflare Zero Trust; `container/cf-zero-trust.crt` is the corporate proxy CA
  needed *only at image-build time* (harmless at runtime). Remove it if building
  off-network.

---

## Project layout

| Path | Purpose |
| --- | --- |
| `src/index.ts` | Worker: routes, login/KV, provisioning reconciler |
| `src/ai.ts` | Workers AI → EmDash seed (name, tagline, posts as Portable Text) |
| `src/ui.ts` | Single-file control-panel UI (login, listings, create flow) |
| `Dockerfile` | Sandbox base + pre-baked EmDash project (the snapshot) |
| `container/emdash-template/` | Pre-scaffolded EmDash (node/blog), patched for tunnels |
| `container/prepare-site.sh` | Hard-links the snapshot into a per-site workspace |
| `wrangler.jsonc` | Worker + Container + DO + KV + AI bindings (RPC transport) |

## Develop / deploy

```bash
npm install
npx wrangler deploy        # builds the container image + deploys the Worker
```

Requires a running Docker daemon (e.g. `colima start`) to build the container image.
