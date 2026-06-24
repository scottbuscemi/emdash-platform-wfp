# Demo Guide — AI Site Builder on Workers for Platforms + EmDash

A presenter's walkthrough for showing a hosting company how they can move from
*managing infrastructure* to *owning the web-experience layer* — using Cloudflare
**Workers for Platforms** + **EmDash** to ship an AI website builder their
customers love.

> **One-liner:** "Your customer types a sentence. Seconds later they have a real,
> branded, editable website running on its own isolated Worker + database — and
> you never touched a server."

---

## 0. Before you start (5-min pre-flight)

Open these tabs ahead of time so the demo flows:

| Tab | URL |
| --- | --- |
| The product (control panel) | https://emdash-platform-wfp.scott-buscemi.workers.dev |
| Cloudflare Dashboard | https://dash.cloudflare.com → account **Scott Buscemi** |
| A finished example site | https://brewed-awakening-vho7.sites.scottwebsites.com |
| Its admin | https://brewed-awakening-vho7.sites.scottwebsites.com/_emdash/admin |

Dashboard sub-tabs worth pre-loading:
- **Workers & Pages → `emdash-platform-wfp`** (the platform app)
- **Workers & Pages → Workers for Platforms** (dispatch namespace `emdash-sites`)
- **Storage & Databases → D1** (per-site databases)
- **AI → Workers AI** (usage/metrics)
- **Containers** (the `emdash-platform-wfp-sandbox` deployer)

Have a couple of fresh prompt ideas ready (pick the audience's vertical), e.g.:
- *"A wood-fired pizzeria in Austin with a patio and weekend live music"*
- *"A boutique fitness studio offering reformer pilates and recovery sauna"*
- *"A coastal bed-and-breakfast with sea-view rooms and a breakfast menu"*

---

## 1. The hook (60 seconds, no slides)

Say this, don't show anything yet:

> "Today, when a customer signs up, you give them a blank install and a stack of
> docs. They churn before they ever publish. What if instead, they described
> their business in one sentence — and you handed them a finished, on-brand,
> fully-editable website in under a minute? Let me show you what that looks like,
> and then show you it's all running on Cloudflare with zero servers for you to
> babysit."

---

## 2. Live demo — the customer experience

1. **Open the control panel** (`emdash-platform-wfp...workers.dev`).
   - "This is *your* product — white-labeled. Today it's 'Acme Hosting.' It's a
     Worker serving a dashboard; nothing else."
2. **Sign in with any email** (e.g. `owner@theaudience.com`).
   - "No passwords for the demo — each email is its own customer workspace."
3. **Point out the existing sites** — the pre-populated WordPress listings at the
   bottom. "This is what their account looks like today: a list of sites they
   manage and worry about."
4. **Click "+ New website"**, type a prompt for the audience's vertical, hit
   **Generate site**.
5. **Call out the template badge** on the provisioning card — e.g. *"Bistro
   template."* "The generator just read the prompt and **picked the best-fit
   template from our library** — a coffee shop gets a warm serif look; a gym gets
   a bold one. That choice is yours to grow and tune."
6. **Narrate the progress** as it provisions (~30–45s):
   *Creating your database → Publishing to the edge → Bringing the CMS online →
   Seeding your content.*
   - "Behind that progress bar: we're spinning up a dedicated database, deploying
     a real CMS as an isolated Worker, and generating the brand, copy, and
     imagery with AI."
7. **Open the finished site.** Walk the homepage:
   - Hero headline + CTA + **topic-matched Unsplash photography**
   - An **opinionated brand color** the AI chose for the niche
   - Value-prop cards, gallery, testimonials, hours/location
   - "This is a *marketing site*, not a blog feed — exactly what a small business
     needs on day one."
8. **Generate a second site in a different vertical** (e.g. a yoga studio, then a
   design agency) to show **different templates auto-selected** — different fonts,
   header layouts, and hero styles, not just different colors. "Same engine, a
   library of looks. This is the difference between a generator and a *good* one."
9. **Click "Admin"** on the card → the EmDash admin.
   - "And it's not a static export — it's a full CMS. They can edit every word,
     swap images, add pages, publish posts. Humans *and* their AI agents can
     manage it through the same APIs and MCP server."

> If you want a guaranteed-clean run, use the pre-built example
> (`brewed-awakening-vho7`) as backup while a fresh one provisions.

---

## 3. The reveal — it's all Cloudflare, and you own none of the infra

Now switch to the **Cloudflare Dashboard** and show the machine behind the magic.
This is the part that makes the hosting company lean in.

### a. The platform app — one Worker
**Workers & Pages → `emdash-platform-wfp`**
- "Your entire product is *one* Worker. It serves the dashboard, calls Workers AI,
  and orchestrates provisioning."
- Show **Metrics** (requests) and **Bindings** (KV, AI, the dispatch namespace,
  the container).

### b. Workers for Platforms — every customer site is an isolated Worker
**Workers & Pages → Workers for Platforms → namespace `emdash-sites`**
- Show the list of **deployed customer sites** (each is a script:
  `brewed-awakening-…`, `mile-high-brews-…`, `cacao-craft-…`, plus the one you
  just made).
- "This is the heart of it. Every customer site is its own **isolated Worker** in
  a dispatch namespace. Isolation, limits, and scaling are per-tenant — handled
  by Cloudflare. You don't run a fleet of VMs or containers per customer."

### c. Per-site databases — D1
**Storage & Databases → D1**
- Show the per-site databases (`<site>-db`).
- "Each site got its own SQL database, provisioned automatically. Content lives
  here. No shared blast radius, no DB ops for you."

### d. The AI layer — Workers AI
**AI → Workers AI**
- Show usage. "The brand name, copy, color palette, and content were generated
  here — on Cloudflare, billed through the same account, no third-party AI
  contract required."

### e. The build/deploy engine — Containers (the clever bit)
**Containers → `emdash-platform-wfp-sandbox`**
- "When a customer hits generate, this sandbox runs the deploy: create the
  database, push the site into the dispatch namespace, seed the AI content. The
  EmDash app is **pre-built once** — new sites are *deploy-only*, which is why
  it's seconds, not minutes. No per-site builds."

### f. Routing — one wildcard, every site
**Websites → `scottwebsites.com` → DNS / Workers Routes**
- Show `*.sites.scottwebsites.com` → the dispatch router.
- "One wildcard route serves unlimited customer sites at clean URLs. In
  production this is *their* domain — `*.sites.theirbrand.com`."

> **Land the point:** "Everything you just saw — compute, isolation, databases,
> AI, routing, TLS — is Cloudflare primitives. There is no server for you to
> patch, scale, or get paged about at 2am."

---

## 4. The story — from infra worry to web-experience expertise

Deliver this as the strategic narrative. This is the reason they should care.

**Today, hosting companies compete on infrastructure** — uptime, disk, PHP
versions, "1-click installs." It's a race to the bottom on a commodity, and
customers still struggle to actually *build a good site*.

**Workers for Platforms takes the infra worry off the table.** Isolation,
scaling, databases, global edge, TLS — Cloudflare runs it. That frees the
platform's engineers and product team to move *up the stack*.

**So what do they compete on instead? The web experience itself.** This demo is
a starting point, not the finish line. The hosting company becomes the expert at
helping customers create the *best* sites, by owning and refining four things:

1. **The template library** — the catalog of looks the generator chooses from.
   Today it ships ~10 distinct templates (different fonts, header layouts, hero
   styles), each tagged with keywords and a description; the generator matches the
   customer's prompt to the best fit. **This is a registry the platform grows over
   time** — add a template (or commission designers to) and every future customer
   can be matched to it. Their template library becomes a curated, defensible
   asset — the "theme marketplace," but auto-applied. *(In the demo, point at the
   template badge and note a cafe got "Bistro" while the agency got "Studio.")*

2. **The dashboard interface** — the create-and-manage experience. Make
   onboarding a delight, add preview, analytics, one-click publish. This is
   *their* product surface to differentiate on.

3. **The system prompts** — the "house style" of generated sites. Tune the AI to
   match their brand of quality: better copy, smarter layouts, vertical-specific
   structure (a restaurant gets a menu + reservations; a gym gets class
   schedules), and smarter template selection. The prompt *is* the product's
   taste, and it's theirs to own.

4. **Prompt-driven editing** — the next leap: let customers *refine their live
   site with natural language* right from this dashboard. "Make the hero warmer,"
   "switch to a bolder template," "add a careers page," "write three posts about
   our new fall menu." EmDash already exposes content, schema, media, and menus
   over APIs and an **MCP server** — so wiring an LLM editing loop on top is a
   natural extension, not a rebuild.

> "You stop being the company that *hosts* the website. You become the company
> that helps customers *create the best possible* website — and you do it with a
> tiny team, because Cloudflare runs the hard parts."

---

## 5. Why this stack, specifically

| Need | Cloudflare / EmDash piece | Why it matters to the platform |
| --- | --- | --- |
| Multi-tenant isolation | **Workers for Platforms** (dispatch namespaces) | Per-customer Workers; no fleet to manage |
| Per-site data | **D1** | A real SQL DB per site, provisioned in code |
| AI generation | **Workers AI** | Brand, copy, content — no external AI vendor |
| Template library | **Registry + per-template themes** | A growing catalog the generator matches to each prompt |
| Imagery | **Unsplash** (topic search) | Real, on-topic royalty-free photos per site |
| Fast provisioning | **Containers** + pre-built bundle | Deploy-only = seconds, not build minutes |
| The CMS | **EmDash** | Astro-native, agent-ready (APIs + MCP), open source |
| Clean URLs + TLS | **Wildcard route + ACM** | Unlimited subdomains on their domain |
| Media | Royalty-free imagery | Sites look complete on first load |

---

## 6. Anticipated questions

- **"Can customers use their own domain?"** Yes — map a custom domain/route to
  the site's Worker; the dispatch model supports custom hostnames per tenant.
- **"How do edits work today vs. tomorrow?"** Today: the full EmDash admin
  (humans + agents via MCP). Tomorrow: natural-language editing surfaced right in
  this dashboard (Section 4.3).
- **"How does this scale to thousands of sites?"** Workers for Platforms is built
  for exactly this — it's how Cloudflare's own platform customers run hundreds of
  thousands of tenant Workers.
- **"What about cost?"** Pay-per-use Workers/D1/AI; no idle VMs per customer. The
  EmDash app is built once and shared across all tenants.
- **"Is this real or smoke?"** Everything in Section 3 is live in a normal
  Cloudflare account — show the dashboard.

---

## 7. Honest "what's demo vs. production" notes (so you're never caught out)

- **Auth** in the control panel is email-only (demo). Production: real auth /
  tying into the platform's existing accounts.
- **Site admin sign-in** uses EmDash's passkey setup on first visit (production
  behavior). The dashboard "Admin" button drops them at that flow.
- **Images** come from the **Unsplash API** (topic search, royalty-free). For a
  production build at scale you'd add attribution/asset management per Unsplash's
  guidelines, or swap in a licensed library.
- **Templates** are ~10 today (a starter library); the registry is built to grow.
  They're distinct visual themes (fonts/header/hero/shape) in one bundle — adding
  more is a registry entry + a style block, no per-site build.
- **One EmDash build fix** (`emdash-cms/emdash#1613`) is currently applied in our
  bundle; it's an open PR to roll into a published EmDash release.
- **The deploy bundle is pre-built**; when the template changes we rebuild it once
  and bump the deployer (see `WORKERS-FOR-PLATFORMS.md`).

---

## 8. Suggested 10-minute run-of-show

| Time | Beat |
| --- | --- |
| 0:00 | The hook (Section 1) |
| 1:00 | Generate a site live; call out the auto-picked template (Section 2.1–2.6) |
| 3:00 | Tour the finished site + admin (Section 2.7, 2.9) |
| 4:30 | Generate a 2nd vertical — different template auto-selected (Section 2.8) |
| 5:30 | Dashboard reveal — WfP, D1, Workers AI, Containers (Section 3) |
| 8:00 | The story: infra → experience expertise + the template library (Section 4) |
| 9:30 | Q&A / "where could you take this?" |

---

## Appendix — live resources (Scott Buscemi account)

- Control panel: `emdash-platform-wfp.scott-buscemi.workers.dev`
- Dispatch router: `wfp-dispatch.scott-buscemi.workers.dev` + route `*.sites.scottwebsites.com/*`
- Dispatch namespace: `emdash-sites`
- Deployer container app: `emdash-platform-wfp-sandbox`
- Template registry: `src/templates.ts`; visual presets: `wfp/deployer/template-overrides/themes.css`
- Example sites (distinct templates, `.sites.scottwebsites.com`):
  - `cozy-cup-3zuf` — Bistro (warm serif), `serenity-studio-r8nd` — Wellness (soft/rounded),
    `bold-creative-i272` — Studio (bold modern)
- Architecture + ops details: see [`WORKERS-FOR-PLATFORMS.md`](./WORKERS-FOR-PLATFORMS.md)
