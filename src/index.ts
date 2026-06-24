import { getSandbox } from "@cloudflare/sandbox";
import { buildSiteSeed } from "./ai";
import { renderApp } from "./ui";

// Re-export the Sandbox Durable Object class (required by the Sandbox SDK).
export { Sandbox } from "@cloudflare/sandbox";

export interface Env {
	Sandbox: DurableObjectNamespace;
	DEMO_KV: KVNamespace;
	AI: Ai;
	SANDBOX_TRANSPORT: string;
}

type SiteStatus = "provisioning" | "ready" | "error";

interface Site {
	id: string;
	name: string;
	prompt: string;
	status: SiteStatus;
	step: string;
	url?: string;
	error?: string;
	createdAt: number;
	bootStartedAt?: number;
}

interface Customer {
	email: string;
	sites: Site[];
}

const PORT = 4321;
const COOKIE = "edemo_email";

// ---------------------------------------------------------------------------
// Demo / fake WordPress listings so the panel never looks empty.
// ---------------------------------------------------------------------------
const DEMO_SITES = [
	{ name: "Riverside Dental", url: "https://riverside-dental.wpdemo.host", engine: "WordPress 6.5", tag: "Business", visits: "12.4k / mo" },
	{ name: "The Daily Knead Bakery", url: "https://dailyknead.wpdemo.host", engine: "WordPress 6.4", tag: "WooCommerce", visits: "8.1k / mo" },
	{ name: "Summit Trail Running Club", url: "https://summittrail.wpdemo.host", engine: "WordPress 6.5", tag: "Community", visits: "3.7k / mo" },
	{ name: "Maple & Oak Interiors", url: "https://mapleoak.wpdemo.host", engine: "WordPress 6.3", tag: "Portfolio", visits: "5.9k / mo" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const json = (data: unknown, init: ResponseInit = {}) =>
	new Response(JSON.stringify(data), {
		...init,
		headers: { "content-type": "application/json", ...(init.headers || {}) },
	});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function getCookie(request: Request, name: string): string | null {
	const header = request.headers.get("cookie") || "";
	for (const part of header.split(";")) {
		const [k, ...v] = part.trim().split("=");
		if (k === name) return decodeURIComponent(v.join("="));
	}
	return null;
}

function validEmail(email: string): boolean {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function siteIdFrom(prompt: string): string {
	const base = prompt
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)/g, "")
		.split("-")
		.slice(0, 3)
		.join("-") || "site";
	const rand = Math.random().toString(36).slice(2, 7);
	return `${base}-${rand}`;
}

async function getCustomer(env: Env, email: string): Promise<Customer> {
	const raw = await env.DEMO_KV.get(`cust:${email}`);
	if (raw) return JSON.parse(raw) as Customer;
	return { email, sites: [] };
}

async function saveCustomer(env: Env, customer: Customer): Promise<void> {
	await env.DEMO_KV.put(`cust:${customer.email}`, JSON.stringify(customer));
}

async function updateSite(
	env: Env,
	email: string,
	siteId: string,
	patch: Partial<Site>,
): Promise<void> {
	const customer = await getCustomer(env, email);
	const idx = customer.sites.findIndex((s) => s.id === siteId);
	if (idx === -1) return;
	customer.sites[idx] = { ...customer.sites[idx], ...patch };
	await saveCustomer(env, customer);
}

// ---------------------------------------------------------------------------
// Provisioning (poll-driven state machine).
//
// Long-running work inside a fetch handler's waitUntil gets evicted, so instead:
//   1. POST does the fast, bounded work synchronously: materialise the site from
//      the snapshot, generate content with Workers AI, and *start* the dev server
//      (which then runs autonomously inside the container).
//   2. Each short GET poll probes readiness and, once up, opens the tunnel.
// No long-lived background task is required.
// ---------------------------------------------------------------------------

// Generate the AI seed once and cache it, so re-provisioning (after a container
// eviction) reuses the same content and the site name stays stable.
async function getOrCreateSeed(env: Env, site: Site): Promise<{ seedJson: string; name: string }> {
	const cached = await env.DEMO_KV.get(`seed:${site.id}`);
	if (cached) return { seedJson: cached, name: site.name };
	const { seed, plan } = await buildSiteSeed(env, site.prompt);
	const seedJson = JSON.stringify(seed, null, 2);
	await env.DEMO_KV.put(`seed:${site.id}`, seedJson);
	return { seedJson, name: plan.title };
}

// Materialise the site in its container and (re)start the dev server. Idempotent
// and cheap: prepare hard-links the pre-built snapshot, then seed → dev runs as a
// single sequential background job inside the same container.
async function kickProvision(env: Env, site: Site): Promise<Site> {
	const id = site.id;
	const dir = `/workspace/${id}`;
	const sandbox = getSandbox(env.Sandbox, id, { normalizeId: true, sleepAfter: "1h" });

	const prep = await sandbox.exec(`/opt/prepare-site.sh ${id}`);
	if (!prep.success) throw new Error(`prepare failed: ${prep.stderr || prep.stdout}`);

	const { seedJson, name } = await getOrCreateSeed(env, site);
	await sandbox.writeFile(`${dir}/seed/seed.json`, seedJson);

	// Seed (imports AI content) then start dev — sequential, single background job.
	await sandbox.exec(
		`sh -lc "(cd ${dir} && npx emdash seed seed/seed.json --on-conflict=update && nohup npm run dev) > /tmp/${id}.log 2>&1 & echo ok"`,
	);

	return {
		...site,
		name,
		status: "provisioning",
		step: "Booting EmDash (migrate + seed + typegen)…",
		bootStartedAt: Date.now(),
	};
}

// Poll-time reconciler: ensure the site is running; rebuild from the snapshot if
// the container was wiped. Returns the (possibly updated) site.
async function advanceProvision(env: Env, site: Site): Promise<Site> {
	if (site.status !== "provisioning") return site;
	const id = site.id;

	// Dev server never started yet → kick it off.
	if (!site.bootStartedAt) {
		try {
			return await kickProvision(env, site);
		} catch (err: any) {
			return { ...site, status: "error", step: "Failed", error: String(err?.message || err) };
		}
	}

	const sandbox = getSandbox(env.Sandbox, id, { normalizeId: true, sleepAfter: "1h" });

	// One round-trip: readiness probe + does the site dir still exist?
	let code = "";
	let dirExists = true;
	try {
		const r = await sandbox.exec(
			`sh -lc 'C=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:${PORT}/_emdash/admin 2>/dev/null); D=$(test -d /workspace/${id} && echo y || echo n); echo "$C|$D"'`,
		);
		const [c, d] = (r.stdout || "").trim().split("|");
		code = c || "";
		dirExists = d !== "n";
	} catch (err) {
		console.error("advance probe error", id, err);
	}

	if (code === "200" || code === "301" || code === "302") {
		const tunnel = await sandbox.tunnels.get(PORT);
		const url = `${tunnel.url}/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin`;
		return { ...site, status: "ready", step: "Live", url };
	}

	// Container was wiped (eviction/restart) — rebuild from the snapshot.
	if (!dirExists) {
		try {
			return await kickProvision(env, { ...site, step: "Re-attaching to a fresh sandbox…" });
		} catch (err: any) {
			return { ...site, status: "error", step: "Failed", error: String(err?.message || err) };
		}
	}

	if (Date.now() - site.bootStartedAt > 6 * 60 * 1000) {
		return { ...site, status: "error", step: "Failed", error: "Timed out waiting for the CMS to boot." };
	}
	return { ...site, step: "Waiting for the CMS to come online…" };
}

// ---------------------------------------------------------------------------
// HTTP routes
// ---------------------------------------------------------------------------
export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname;
		const email = getCookie(request, COOKIE);

		// --- API ---
		if (path === "/api/login" && request.method === "POST") {
			const body = (await request.json().catch(() => ({}))) as { email?: string };
			const e = (body.email || "").trim().toLowerCase();
			if (!validEmail(e)) return json({ error: "Enter a valid email address." }, { status: 400 });
			const customer = await getCustomer(env, e);
			await saveCustomer(env, customer);
			return json(
				{ email: e },
				{
					headers: {
						"set-cookie": `${COOKIE}=${encodeURIComponent(e)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`,
					},
				},
			);
		}

		if (path === "/api/logout" && request.method === "POST") {
			return json(
				{ ok: true },
				{ headers: { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` } },
			);
		}

		if (path === "/api/me") {
			if (!email) return json({ authenticated: false }, { status: 401 });
			return json({ authenticated: true, email });
		}

		if (path === "/api/sites" && request.method === "GET") {
			if (!email) return json({ error: "unauthorized" }, { status: 401 });
			const customer = await getCustomer(env, email);
			return json({ sites: customer.sites, demoSites: DEMO_SITES });
		}

		if (path === "/api/sites" && request.method === "POST") {
			if (!email) return json({ error: "unauthorized" }, { status: 401 });
			const body = (await request.json().catch(() => ({}))) as { prompt?: string };
			const prompt = (body.prompt || "").trim();
			if (prompt.length < 3) return json({ error: "Describe the site you want to build." }, { status: 400 });

			let site: Site = {
				id: siteIdFrom(prompt),
				name: "New EmDash site",
				prompt,
				status: "provisioning",
				step: "Allocating sandbox container…",
				createdAt: Date.now(),
			};
			const customer = await getCustomer(env, email);
			customer.sites.unshift(site);
			await saveCustomer(env, customer);

			// Bounded synchronous work: snapshot → AI content → start dev server.
			try {
				site = await kickProvision(env, site);
			} catch (err: any) {
				console.error("kickProvision error", site.id, err);
				site = { ...site, status: "error", step: "Failed", error: String(err?.message || err) };
			}
			await updateSite(env, email, site.id, site);
			return json({ site });
		}

		const siteMatch = path.match(/^\/api\/sites\/([a-z0-9-]+)$/);
		if (siteMatch && request.method === "GET") {
			if (!email) return json({ error: "unauthorized" }, { status: 401 });
			const customer = await getCustomer(env, email);
			let site = customer.sites.find((s) => s.id === siteMatch[1]);
			if (!site) return json({ error: "not found" }, { status: 404 });
			if (site.status === "provisioning") {
				const advanced = await advanceProvision(env, site);
				if (advanced.status !== site.status || advanced.step !== site.step || advanced.url !== site.url) {
					await updateSite(env, email, site.id, advanced);
				}
				site = advanced;
			}
			return json({ site });
		}

		// Debug helper: inspect a site's sandbox (dev log + readiness probe).
		const dbgMatch = path.match(/^\/api\/debug\/([a-z0-9-]+)$/);
		if (dbgMatch && request.method === "GET") {
			if (!email) return json({ error: "unauthorized" }, { status: 401 });
			const id = dbgMatch[1];
			const sandbox = getSandbox(env.Sandbox, id, { normalizeId: true, sleepAfter: "1h" });
			const log = await sandbox.exec(`sh -lc 'tail -c 4000 /tmp/${id}.log 2>/dev/null || echo "(no log)"'`);
			const probe = await sandbox.exec(`sh -lc 'curl -s -o /dev/null -w "%{http_code}" http://localhost:${PORT}/_emdash/admin || echo conn-fail'`);
			const ps = await sandbox.exec(`sh -lc 'ps aux | grep -E "astro|node" | grep -v grep | head -5'`);
			const dbq = await sandbox.exec(
				`sh -lc 'cd /workspace/${id} && node -e "try{const db=require(\\"better-sqlite3\\")(\\"data.db\\");const tables=db.prepare(\\"select name from sqlite_master where type=\\x27table\\x27\\").all().map(t=>t.name);const out={tables};for(const t of tables){if(/content|post|entr/i.test(t)){try{out[t]=db.prepare(\\"select count(*) c from \\"+t).get().c}catch(e){}}}console.log(JSON.stringify(out))}catch(e){console.log(\\"ERR \\"+e.message)}"'`,
			);
			return json({ probe: (probe.stdout || "").trim(), db: (dbq.stdout || dbq.stderr || "").trim(), log: log.stdout || "", ps: ps.stdout || "" });
		}

		// --- App shell ---
		if (path === "/" || path === "/index.html") {
			return new Response(renderApp(), {
				headers: { "content-type": "text/html; charset=utf-8" },
			});
		}

		return new Response("Not found", { status: 404 });
	},
};
