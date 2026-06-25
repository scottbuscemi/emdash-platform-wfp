import { getSandbox } from "@cloudflare/sandbox";
import { generateSiteBrief, briefToSql, interpretEdit, editActionToStatements } from "./ai";
import { templateById } from "./templates";
import { renderApp } from "./ui";
import { renderEditApp } from "./ui-edit";

// Re-export the Sandbox Durable Object class (required by the Sandbox SDK).
export { Sandbox } from "@cloudflare/sandbox";

export interface Env {
	Sandbox: DurableObjectNamespace;
	DEMO_KV: KVNamespace;
	AI: Ai;
	SANDBOX_TRANSPORT?: string;
	// Provisioning config / secrets
	CLOUDFLARE_API_TOKEN: string;
	CLOUDFLARE_ACCOUNT_ID: string;
	UNSPLASH_ACCESS_KEY?: string;
	NAMESPACE: string;
	SESSION_KV_ID: string;
	MEDIA_BUCKET: string;
	SITE_HOST_SUFFIX: string;
}

type SiteStatus = "provisioning" | "ready" | "error";

interface Site {
	id: string; // subdomain label / dispatch script name
	name: string;
	prompt: string;
	status: SiteStatus;
	step: string;
	url?: string;
	error?: string;
	createdAt: number;
	bootStartedAt?: number;
	lastKickAt?: number;
	template?: string;
}

interface Customer {
	email: string;
	sites: Site[];
}

const COOKIE = "edemo_email";
const DEPLOYER = "deployer-v11"; // shared deployer sandbox id (bump to force a fresh image)

const DEMO_SITES = [
	{ name: "Riverside Dental", url: "https://riverside-dental.wpdemo.host", engine: "WordPress 6.5", tag: "Business", visits: "12.4k / mo" },
	{ name: "The Daily Knead Bakery", url: "https://dailyknead.wpdemo.host", engine: "WordPress 6.4", tag: "WooCommerce", visits: "8.1k / mo" },
	{ name: "Summit Trail Running Club", url: "https://summittrail.wpdemo.host", engine: "WordPress 6.5", tag: "Community", visits: "3.7k / mo" },
	{ name: "Maple & Oak Interiors", url: "https://mapleoak.wpdemo.host", engine: "WordPress 6.3", tag: "Portfolio", visits: "5.9k / mo" },
];

const json = (data: unknown, init: ResponseInit = {}) =>
	new Response(JSON.stringify(data), {
		...init,
		headers: { "content-type": "application/json", ...(init.headers || {}) },
	});

function getCookie(request: Request, name: string): string | null {
	const header = request.headers.get("cookie") || "";
	for (const part of header.split(";")) {
		const [k, ...v] = part.trim().split("=");
		if (k === name) return decodeURIComponent(v.join("="));
	}
	return null;
}

const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// Build a valid DNS-label / dispatch script name from a title.
function labelize(title: string): string {
	const base = title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-+|-+$)/g, "")
		.replace(/-+/g, "-")
		.slice(0, 40)
		.replace(/-+$/g, "") || "site";
	const rand = Math.random().toString(36).slice(2, 6);
	return `${base}-${rand}`;
}

async function getCustomer(env: Env, email: string): Promise<Customer> {
	const raw = await env.DEMO_KV.get(`cust:${email}`);
	return raw ? (JSON.parse(raw) as Customer) : { email, sites: [] };
}
async function saveCustomer(env: Env, c: Customer): Promise<void> {
	await env.DEMO_KV.put(`cust:${c.email}`, JSON.stringify(c));
}
async function updateSite(env: Env, email: string, id: string, patch: Partial<Site>): Promise<void> {
	const c = await getCustomer(env, email);
	const i = c.sites.findIndex((s) => s.id === id);
	if (i === -1) return;
	c.sites[i] = { ...c.sites[i], ...patch };
	await saveCustomer(env, c);
}

function deployer(env: Env) {
	return getSandbox(env.Sandbox, DEPLOYER, { sleepAfter: "30m" });
}
function provisionEnv(env: Env): Record<string, string> {
	return {
		CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN,
		CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID,
		NAMESPACE: env.NAMESPACE,
		SESSION_KV_ID: env.SESSION_KV_ID,
		MEDIA_BUCKET: env.MEDIA_BUCKET,
		SITE_HOST_SUFFIX: env.SITE_HOST_SUFFIX,
	};
}

// Kick provisioning in the (shared) deployer container as a background job.
async function kickProvision(env: Env, site: Site): Promise<void> {
	const sandbox = deployer(env);
	const sql = await env.DEMO_KV.get(`sql:${site.id}`);
	if (!sql) throw new Error("missing generated seed sql");
	await sandbox.writeFile(`/tmp/${site.id}.sql`, sql);
	await sandbox.exec(
		`sh -lc 'nohup /opt/provision.sh ${site.id} /tmp/${site.id}.sql > /tmp/${site.id}.log 2>&1 & echo ok'`,
		{ env: provisionEnv(env) },
	);
}

// Poll reconciler: read the provision log; mark ready/error; re-kick if needed.
async function advanceProvision(env: Env, site: Site): Promise<Site> {
	if (site.status !== "provisioning") return site;
	const now = Date.now();
	let out = "";
	try {
		const log = await deployer(env).exec(`sh -lc 'tail -c 600 /tmp/${site.id}.log 2>/dev/null || true'`);
		out = log.stdout || "";
	} catch (err) {
		// Container likely still cold-starting; fall through to re-kick logic.
		console.error("advance log read failed", site.id, err);
	}

	if (out.includes("PROVISIONED")) {
		return { ...site, status: "ready", step: "Live", url: `https://${site.id}.${env.SITE_HOST_SUFFIX}/` };
	}

	const started = out.includes("::");
	if (!started) {
		// Provision hasn't begun (first deploy / cold start). Re-kick, throttled.
		if (!site.lastKickAt || now - site.lastKickAt > 15000) {
			try {
				await kickProvision(env, site);
			} catch (err) {
				console.error("re-kick failed (container warming?)", site.id, err);
			}
			return { ...site, lastKickAt: now, step: "Allocating deployer…" };
		}
		if (site.bootStartedAt && now - site.bootStartedAt > 6 * 60 * 1000) {
			return { ...site, status: "error", step: "Failed", error: "Provisioning did not start in time." };
		}
		return { ...site, step: "Allocating deployer…" };
	}

	let step = "Deploying to Workers for Platforms…";
	if (out.includes("::5")) step = "Seeding your content…";
	else if (out.includes("::4")) step = "Bringing the CMS online…";
	else if (out.includes("::3")) step = "Publishing to the edge…";
	else if (out.includes("::2")) step = "Configuring bindings…";
	else if (out.includes("::1")) step = "Creating your database…";

	if (site.bootStartedAt && now - site.bootStartedAt > 6 * 60 * 1000) {
		return { ...site, status: "error", step: "Failed", error: out.slice(-200) || "Provisioning timed out." };
	}
	return { ...site, step };
}

export default {
	async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname;
		const email = getCookie(request, COOKIE);

		if (path === "/api/login" && request.method === "POST") {
			const body = (await request.json().catch(() => ({}))) as { email?: string };
			const e = (body.email || "").trim().toLowerCase();
			if (!validEmail(e)) return json({ error: "Enter a valid email address." }, { status: 400 });
			await saveCustomer(env, await getCustomer(env, e));
			return json(
				{ email: e },
				{ headers: { "set-cookie": `${COOKIE}=${encodeURIComponent(e)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400` } },
			);
		}

		if (path === "/api/logout" && request.method === "POST") {
			return json({ ok: true }, { headers: { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` } });
		}

		if (path === "/api/me") {
			return email ? json({ authenticated: true, email }) : json({ authenticated: false }, { status: 401 });
		}

		if (path === "/api/sites" && request.method === "GET") {
			if (!email) return json({ error: "unauthorized" }, { status: 401 });
			const c = await getCustomer(env, email);
			return json({ sites: c.sites, demoSites: DEMO_SITES });
		}

		if (path === "/api/sites" && request.method === "POST") {
			if (!email) return json({ error: "unauthorized" }, { status: 401 });
			const body = (await request.json().catch(() => ({}))) as { prompt?: string };
			const prompt = (body.prompt || "").trim();
			if (prompt.length < 3) return json({ error: "Describe the site you want to build." }, { status: 400 });

			// AI brief -> name + complete seed SQL (bounded, fast).
			const brief = await generateSiteBrief(env, prompt);
			const id = labelize(brief.title);
			const sql = briefToSql(brief);
			await env.DEMO_KV.put(`sql:${id}`, sql, { expirationTtl: 3600 });

			let site: Site = {
				id,
				name: brief.title,
				prompt,
				status: "provisioning",
				step: "Allocating deployer…",
				createdAt: Date.now(),
				bootStartedAt: Date.now(),
				lastKickAt: Date.now(),
				template: templateById(brief.template).label,
			};
			const c = await getCustomer(env, email);
			c.sites.unshift(site);
			await saveCustomer(env, c);

			// Kick provisioning; if the container is still cold-starting this may
			// throw — that's fine, the poll reconciler re-kicks until it lands.
			try {
				await kickProvision(env, site);
			} catch (err) {
				console.error("initial kick failed (container warming?)", id, err);
			}
			return json({ site });
		}

		const m = path.match(/^\/api\/sites\/([a-z0-9-]+)$/);
		if (m && request.method === "GET") {
			if (!email) return json({ error: "unauthorized" }, { status: 401 });
			const c = await getCustomer(env, email);
			let site = c.sites.find((s) => s.id === m[1]);
			if (!site) return json({ error: "not found" }, { status: 404 });
			if (site.status === "provisioning") {
				const adv = await advanceProvision(env, site);
				if (adv.status !== site.status || adv.step !== site.step || adv.url !== site.url) {
					await updateSite(env, email, site.id, adv);
				}
				site = adv;
			}
			return json({ site });
		}

		// --- Edit interface ---
		if (path === "/edit") {
			if (!email) return Response.redirect(new URL("/", request.url).toString(), 302);
			const id = url.searchParams.get("site") || "";
			const c = await getCustomer(env, email);
			const site = c.sites.find((s) => s.id === id && s.status === "ready");
			if (!site) return new Response("Site not found", { status: 404 });
			const siteUrl = `https://${site.id}.${env.SITE_HOST_SUFFIX}/`;
			return new Response(renderEditApp({ id: site.id, name: site.name, url: siteUrl }), {
				headers: { "content-type": "text/html; charset=utf-8" },
			});
		}

		if (path === "/api/edit" && request.method === "POST") {
			if (!email) return json({ error: "unauthorized" }, { status: 401 });
			const body = (await request.json().catch(() => ({}))) as { site?: string; message?: string };
			const c = await getCustomer(env, email);
			const site = c.sites.find((s) => s.id === body.site && s.status === "ready");
			if (!site) return json({ error: "not found" }, { status: 404 });
			const message = (body.message || "").trim();
			if (!message) return json({ error: "empty message" }, { status: 400 });

			const action = await interpretEdit(env, message);
			const statements = editActionToStatements(action);
			let applied = false;
			if (statements.length) {
				try {
					const dbId = await resolveDbId(env, site.id);
					for (const st of statements) await d1Query(env, dbId, st.sql, st.params);
					applied = true;
				} catch (err: any) {
					console.error("edit apply failed", site.id, err);
					return json({ reply: `I understood that, but applying it failed: ${String(err?.message || err)}`, applied: false });
				}
			}
			return json({ reply: action.reply, applied, action: action.action });
		}

		if (path === "/" || path === "/index.html") {
			return new Response(renderApp(), { headers: { "content-type": "text/html; charset=utf-8" } });
		}
		return new Response("Not found", { status: 404 });
	},
};

// ---------------------------------------------------------------------------
// D1 REST helpers (apply live edits to a per-site database).
// ---------------------------------------------------------------------------
const CF_API = "https://api.cloudflare.com/client/v4";

async function resolveDbId(env: Env, site: string): Promise<string> {
	const cacheKey = `d1id:${site}`;
	const cached = await env.DEMO_KV.get(cacheKey);
	if (cached) return cached;
	const r = await fetch(
		`${CF_API}/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/d1/database?name=${encodeURIComponent(site + "-db")}`,
		{ headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` } },
	);
	const j: any = await r.json();
	const idVal = j?.result?.[0]?.uuid;
	if (!idVal) throw new Error(`could not resolve D1 id for ${site}-db`);
	await env.DEMO_KV.put(cacheKey, idVal, { expirationTtl: 86400 });
	return idVal;
}

async function d1Query(env: Env, dbId: string, sql: string, params: any[] = []): Promise<void> {
	const r = await fetch(`${CF_API}/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/d1/database/${dbId}/query`, {
		method: "POST",
		headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, "content-type": "application/json" },
		body: JSON.stringify({ sql, params }),
	});
	const j: any = await r.json();
	if (!j.success) throw new Error(`D1 query failed: ${JSON.stringify(j.errors)}`);
}
