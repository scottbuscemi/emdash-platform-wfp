// Turns a natural-language prompt into an EmDash seed file.
//
// We start from the real blog starter seed (collections, taxonomies, menus,
// bylines, widgets all preserved) and only replace the site identity
// (title/tagline) and the posts, so the generated site is fully functional.

import baseSeed from "../container/emdash-template/seed/seed.json";

export interface GeneratedPost {
	title: string;
	excerpt: string;
	heading: string;
	paragraphs: string[];
}

export interface SitePlan {
	title: string;
	tagline: string;
	posts: GeneratedPost[];
}

interface Env {
	AI: Ai;
}

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

function slugify(input: string): string {
	return input
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)/g, "")
		.slice(0, 60) || "post";
}

let keyCounter = 0;
function key(): string {
	return `k${keyCounter++}`;
}

// Build EmDash Portable Text from a heading + paragraphs.
function toPortableText(post: GeneratedPost) {
	const blocks: unknown[] = [];
	const paras = post.paragraphs.length ? post.paragraphs : [post.excerpt];
	// Lead paragraph(s)
	const half = Math.ceil(paras.length / 2);
	paras.slice(0, half).forEach((text) => {
		blocks.push({
			_type: "block",
			style: "normal",
			children: [{ _type: "span", text, _key: key() }],
			_key: key(),
		});
	});
	if (post.heading) {
		blocks.push({
			_type: "block",
			style: "h2",
			children: [{ _type: "span", text: post.heading, _key: key() }],
			_key: key(),
		});
	}
	paras.slice(half).forEach((text) => {
		blocks.push({
			_type: "block",
			style: "normal",
			children: [{ _type: "span", text, _key: key() }],
			_key: key(),
		});
	});
	return blocks;
}

// Reuse the curated stock imagery that ships with the starter so generated
// posts still have featured images.
function baseImages(): { url: string; alt: string; filename: string }[] {
	try {
		const posts = (baseSeed as any).content?.posts ?? [];
		return posts
			.map((p: any) => p?.data?.featured_image?.$media)
			.filter(Boolean);
	} catch {
		return [];
	}
}

function fallbackPlan(prompt: string): SitePlan {
	const clean = prompt.trim().replace(/\s+/g, " ");
	const title = clean.length > 48 ? clean.slice(0, 48) + "…" : clean || "My New Site";
	return {
		title: title.replace(/^(a |an |the )/i, (m) => m.toUpperCase()),
		tagline: `Fresh writing on ${clean.toLowerCase() || "ideas worth sharing"}.`,
		posts: [
			{
				title: "Welcome",
				excerpt: `The first post on ${title}.`,
				heading: "What to expect",
				paragraphs: [
					`This site was generated from a single prompt: "${clean}".`,
					"Every part of it — the schema, the content, the admin — is real EmDash, running live. Start editing in the admin to make it yours.",
				],
			},
		],
	};
}

// Workers AI returns several shapes depending on model/runtime:
//  - { response: "<text>" }                (classic)
//  - { response: { ...parsed object... } }  (auto-parsed JSON)
//  - { choices: [{ message: { content }}] } (OpenAI/vLLM style)
function extractPlanObject(res: any): any {
	if (typeof res === "string") return JSON.parse(stripToJson(res));
	// Prefer the authoritative full text (choices/content), then string response.
	const content = res?.choices?.[0]?.message?.content;
	if (typeof content === "string" && content.trim()) return JSON.parse(stripToJson(content));
	if (typeof res?.response === "string" && res.response.trim()) return JSON.parse(stripToJson(res.response));
	if (res?.response && typeof res.response === "object") return res.response;
	throw new Error("no parseable content in AI response");
}

function stripToJson(text: string): string {
	const start = text.indexOf("{");
	const end = text.lastIndexOf("}");
	if (start === -1 || end === -1) throw new Error("no json");
	return text.slice(start, end + 1);
}

async function generatePlan(env: Env, prompt: string): Promise<SitePlan> {
	const system = [
		"You are a content strategist generating seed content for a new blog/site CMS.",
		"Given a short description, respond with STRICT JSON only — no markdown, no commentary.",
		"Schema:",
		'{ "title": string, "tagline": string, "posts": [ { "title": string, "excerpt": string, "heading": string, "paragraphs": [string, string, string] } ] }',
		"Rules: title is 1-4 words, a real brand-like name (not the raw prompt). tagline is one specific sentence (no 'Welcome to my blog'). Generate 3 posts. Each post has 3 substantive paragraphs (2-4 sentences each) of real, specific editorial content about the topic. excerpt is one sentence.",
	].join("\n");

	const res: any = await env.AI.run(MODEL as any, {
		messages: [
			{ role: "system", content: system },
			{ role: "user", content: prompt },
		],
		max_tokens: 2800,
		temperature: 0.7,
	});

	const parsed = extractPlanObject(res);
	if (!parsed.title || !Array.isArray(parsed.posts) || parsed.posts.length === 0) {
		throw new Error("incomplete plan");
	}
	// Normalise
	const posts: GeneratedPost[] = parsed.posts.slice(0, 4).map((p: any) => ({
		title: String(p.title ?? "Untitled"),
		excerpt: String(p.excerpt ?? ""),
		heading: String(p.heading ?? ""),
		paragraphs: Array.isArray(p.paragraphs)
			? p.paragraphs.map((x: any) => String(x)).filter(Boolean)
			: [],
	}));
	return {
		title: String(parsed.title).slice(0, 60),
		tagline: String(parsed.tagline ?? "").slice(0, 160),
		posts,
	};
}

export async function debugPlan(env: Env, prompt: string): Promise<any> {
	const system = [
		"You are a content strategist generating seed content for a new blog/site CMS.",
		"Given a short description, respond with STRICT JSON only — no markdown, no commentary.",
		"Schema:",
		'{ "title": string, "tagline": string, "posts": [ { "title": string, "excerpt": string, "heading": string, "paragraphs": [string, string, string] } ] }',
		"Rules: title is 1-4 words, a real brand-like name (not the raw prompt). tagline is one specific sentence (no 'Welcome to my blog'). Generate 3 posts. Each post has 3 substantive paragraphs (2-4 sentences each) of real, specific editorial content about the topic. excerpt is one sentence.",
	].join("\n");
	const res: any = await env.AI.run(MODEL as any, {
		messages: [
			{ role: "system", content: system },
			{ role: "user", content: prompt },
		],
		max_tokens: 2800,
		temperature: 0.7,
	});
	const finishReason = res?.choices?.[0]?.finish_reason;
	const content = res?.choices?.[0]?.message?.content;
	let parseError = null;
	try {
		extractPlanObject(res);
	} catch (e: any) {
		parseError = String(e?.message || e);
	}
	return {
		finishReason,
		usage: res?.usage,
		responseType: typeof res?.response,
		contentLen: typeof content === "string" ? content.length : null,
		contentTail: typeof content === "string" ? content.slice(-200) : null,
		parseError,
	};
}

export interface BuiltSeed {
	seed: any;
	plan: SitePlan;
}

// Plan generation with one retry, falling back to a derived plan.
export async function generateSitePlan(env: Env, prompt: string): Promise<SitePlan> {
	let plan: SitePlan | null = null;
	for (let attempt = 0; attempt < 2 && !plan; attempt++) {
		try {
			plan = await generatePlan(env, prompt);
		} catch (err) {
			console.error(`AI plan generation attempt ${attempt + 1} failed:`, err);
		}
	}
	return plan || fallbackPlan(prompt);
}

// Emit EmDash D1 seed SQL from a plan: site title/tagline into `options`,
// posts into `ec_posts` as Portable Text. FK columns are nulled (content lives
// on the row); `defer_foreign_keys` keeps the load order-independent.
export function planToSql(plan: SitePlan): string {
	const esc = (s: string) => String(s).replace(/'/g, "''");
	const jval = (s: string) => `'${esc(JSON.stringify(s))}'`; // options value = JSON-encoded
	const now = new Date().toISOString().replace("T", " ").slice(0, 19);
	const rid = () => "p" + Math.random().toString(36).slice(2, 12);

	let sql = "PRAGMA defer_foreign_keys=true;\nDELETE FROM ec_posts;\n";
	sql += `INSERT OR REPLACE INTO options (name,value) VALUES ('site:title', ${jval(plan.title)});\n`;
	sql += `INSERT OR REPLACE INTO options (name,value) VALUES ('site:tagline', ${jval(plan.tagline)});\n`;
	keyCounter = 0;
	plan.posts.slice(0, 4).forEach((post, i) => {
		const content = JSON.stringify(toPortableText(post));
		sql +=
			`INSERT INTO ec_posts (id,slug,status,created_at,updated_at,published_at,version,locale,title,content,excerpt) VALUES (` +
			`'${rid()}','${slugify(post.title)}-${i}','published','${now}','${now}','${now}',1,'en',` +
			`'${esc(post.title)}','${esc(content)}','${esc(post.excerpt)}');\n`;
	});
	return sql;
}

export async function buildSiteSeed(env: Env, prompt: string): Promise<BuiltSeed> {
	const plan = await generateSitePlan(env, prompt);

	keyCounter = 0;
	const seed = JSON.parse(JSON.stringify(baseSeed));
	seed.settings = { ...seed.settings, title: plan.title, tagline: plan.tagline };
	seed.meta = {
		...seed.meta,
		name: plan.title,
		description: plan.tagline,
	};

	const images = baseImages();
	seed.content = seed.content ?? {};
	seed.content.posts = plan.posts.map((post, i) => {
		const entry: any = {
			id: `post-${i + 1}`,
			slug: slugify(post.title),
			status: "published",
			data: {
				title: post.title,
				excerpt: post.excerpt,
				content: toPortableText(post),
			},
		};
		const img = images[i % Math.max(images.length, 1)];
		if (img) {
			entry.data.featured_image = { $media: img };
		}
		return entry;
	});

	return { seed, plan };
}
