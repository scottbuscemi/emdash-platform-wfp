// Turns a prompt into a complete, branded small-business website: brand identity
// + accent color, a marketing homepage (hero, highlights, testimonials, visit
// info, gallery), an About page, and a few news posts — emitted as D1 seed SQL.

import { templateById, pickTemplateByKeywords, templateMenu, TEMPLATES } from "./templates";

interface Env {
	AI: Ai;
	UNSPLASH_ACCESS_KEY?: string;
}

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export interface Highlight {
	title: string;
	body: string;
}
export interface Testimonial {
	quote: string;
	author: string;
	context: string;
}
export interface BriefPost {
	title: string;
	excerpt: string;
	heading: string;
	paragraphs: string[];
	imageKeywords: string;
	imageUrl?: string;
}

export interface SiteBrief {
	title: string;
	tagline: string;
	template: string;
	accent: string;
	accentHover: string;
	colorMode: "light" | "dark";
	heroHeadline: string;
	heroSubhead: string;
	ctaLabel: string;
	heroKeywords: string;
	introHeading: string;
	introText: string;
	highlights: Highlight[];
	testimonials: Testimonial[];
	visit: { heading: string; text: string; hours: string; location: string };
	about: { heading: string; paragraphs: string[] };
	categories: string[];
	posts: BriefPost[];
	footerBlurb: string;
	heroImageUrl?: string;
	galleryUrls?: string[];
}

// ---------------------------------------------------------------------------
const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function ulid(): string {
	let s = "";
	for (let i = 0; i < 26; i++) s += B32[Math.floor(Math.random() * 32)];
	return s;
}
function slugify(input: string, max = 50): string {
	return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, max) || "item";
}
function hashLock(s: string): number {
	let h = 0;
	for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
	return h % 100000;
}
function imageUrl(keywords: string, lockSeed: string): string {
	const kw = encodeURIComponent((keywords || "abstract").trim().replace(/\s+/g, ","));
	return `https://loremflickr.com/1200/800/${kw}?lock=${hashLock(lockSeed)}`;
}

// Topic-relevant royalty-free images from Unsplash (one search per site, then
// distribute results across hero/posts/gallery). Falls back to loremflickr.
async function unsplashSearch(key: string, query: string, count: number): Promise<string[]> {
	const u = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=${count}&orientation=landscape&content_filter=high`;
	const r = await fetch(u, { headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" } });
	if (!r.ok) throw new Error(`unsplash ${r.status}`);
	const j: any = await r.json();
	return (j.results || [])
		.map((p: any) => p?.urls?.raw)
		.filter((x: any): x is string => typeof x === "string")
		.map((raw: string) => `${raw}&w=1200&h=800&fit=crop&q=80`);
}

async function resolveImages(env: Env, brief: SiteBrief): Promise<void> {
	const query = (brief.heroKeywords || brief.title).replace(/,/g, " ").trim();
	let pool: string[] = [];
	if (env.UNSPLASH_ACCESS_KEY) {
		try {
			pool = await unsplashSearch(env.UNSPLASH_ACCESS_KEY, query, 12);
		} catch (err) {
			console.error("Unsplash search failed, falling back to loremflickr:", err);
		}
	}
	const pick = (i: number, kwSeed: string, kws: string) => (pool.length ? pool[i % pool.length] : imageUrl(kws, kwSeed));
	brief.heroImageUrl = pick(0, "hero-" + brief.title, `${brief.heroKeywords} ${brief.title}`);
	brief.posts.forEach((p, i) => {
		p.imageUrl = pick(i + 1, "post-" + i + p.title, p.imageKeywords);
	});
	brief.galleryUrls = [1, 2, 3, 4].map((i) => pick(i + 1, "gal-" + i, brief.posts[i % brief.posts.length]?.imageKeywords || brief.heroKeywords));
}
const isHex = (s: unknown): s is string => typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s);

let keyCounter = 0;
const key = () => `k${keyCounter++}`;
function blocks(paragraphs: string[], heading?: string): unknown[] {
	const out: unknown[] = [];
	const paras = paragraphs.length ? paragraphs : [""];
	const half = Math.ceil(paras.length / 2);
	const para = (text: string) =>
		out.push({ _type: "block", style: "normal", children: [{ _type: "span", text, _key: key() }], _key: key() });
	paras.slice(0, half).forEach(para);
	if (heading) out.push({ _type: "block", style: "h2", children: [{ _type: "span", text: heading, _key: key() }], _key: key() });
	paras.slice(half).forEach(para);
	return out;
}

function extractJson(res: any): any {
	if (typeof res === "string") return JSON.parse(strip(res));
	const c = res?.choices?.[0]?.message?.content;
	if (typeof c === "string" && c.trim()) return JSON.parse(strip(c));
	if (typeof res?.response === "string" && res.response.trim()) return JSON.parse(strip(res.response));
	if (res?.response && typeof res.response === "object") return res.response;
	throw new Error("no parseable AI content");
}
function strip(t: string): string {
	const a = t.indexOf("{");
	const b = t.lastIndexOf("}");
	if (a === -1 || b === -1) throw new Error("no json");
	return t.slice(a, b + 1);
}

function fallbackBrief(prompt: string): SiteBrief {
	const clean = prompt.trim().replace(/\s+/g, " ");
	const title = (clean.length > 36 ? clean.slice(0, 36) : clean || "New Business").replace(/\b\w/g, (m) => m.toUpperCase());
	return {
		title,
		tagline: `${clean || "What we do"}, done right.`,
		template: pickTemplateByKeywords(prompt),
		accent: "#b5651d",
		accentHover: "#8a4e16",
		colorMode: "light",
		heroHeadline: title,
		heroSubhead: `${clean || "Welcome"} — come see what we're about.`,
		ctaLabel: "Visit Us",
		heroKeywords: clean || "storefront",
		introHeading: "Why you'll love us",
		introText: `${title} is built around ${clean || "great experiences"}.`,
		highlights: [
			{ title: "Crafted with care", body: "Quality you can feel in every detail." },
			{ title: "Locally loved", body: "A neighborhood favorite you'll keep coming back to." },
			{ title: "Here for you", body: "Friendly service, every single day." },
		],
		testimonials: [
			{ quote: "Absolutely the best around. I'm a regular now!", author: "Jordan M.", context: "Local guest" },
			{ quote: "Friendly staff and a great atmosphere.", author: "Sam P.", context: "Google review" },
		],
		visit: { heading: "Come visit", text: "We'd love to see you.", hours: "Mon–Sat, 7am–6pm", location: "123 Main Street" },
		about: { heading: "Our story", paragraphs: [`${title} started with a simple idea: ${clean}.`, "Everything here is editable in your EmDash admin."] },
		categories: ["News", "Updates"],
		posts: [1, 2, 3].map((i) => ({
			title: `${title} News ${i}`,
			excerpt: `The latest from ${title}.`,
			heading: "Details",
			paragraphs: [`Placeholder news about ${clean}.`, "Edit in the admin."],
			imageKeywords: clean || "storefront",
		})),
		footerBlurb: `${title} — ${clean}.`,
	};
}

async function generateOnce(env: Env, prompt: string): Promise<SiteBrief> {
	const system = [
		"You are a brand and web designer creating a complete marketing website for a small business or organization from a short description.",
		"Respond with STRICT JSON only — no markdown, no commentary.",
		"This is a MARKETING homepage, not a blog. Lead with the brand, value proposition, highlights, and a reason to visit.",
		"Pick the single best-fit template id for this business from this list:",
		templateMenu(),
		"Schema:",
		`{
  "title": string,            // 1-3 word brand name, NOT the raw prompt
  "template": string,         // the best-fit template id from the list above
  "tagline": string,          // short, confident
  "accent": string,           // brand accent #rrggbb, opinionated for the niche
  "accentHover": string,      // slightly darker #rrggbb
  "colorMode": "light"|"dark",
  "heroHeadline": string,     // punchy hero headline (e.g. "Down the Street From Ordinary"), NOT just the name
  "heroSubhead": string,      // one warm sentence
  "ctaLabel": string,         // hero button label (e.g. "Visit Us", "Book a Table", "See the Menu")
  "heroKeywords": string,     // 1-3 comma-separated photo keywords for the hero image
  "introHeading": string,     // section heading (e.g. "You'll Love It Here")
  "introText": string,        // one sentence
  "highlights": [             // 3-4 value props
    { "title": string, "body": string }
  ],
  "testimonials": [           // 2-3 realistic customer reviews
    { "quote": string, "author": string, "context": string }
  ],
  "visit": { "heading": string, "text": string, "hours": string, "location": string },
  "about": { "heading": string, "paragraphs": [string, string] },
  "categories": [string, string],
  "posts": [                  // exactly 3 short news/blog posts (secondary)
    { "title": string, "excerpt": string, "heading": string, "paragraphs": [string, string],
      "imageKeywords": string }
  ],
  "footerBlurb": string
}`,
		"Rules: specific, real copy for the niche (no lorem ipsum, no 'welcome to my blog'). Accent color intentional for the brand. Invent plausible hours/location.",
	].join("\n");

	const res: any = await env.AI.run(MODEL as any, {
		messages: [
			{ role: "system", content: system },
			{ role: "user", content: prompt },
		],
		max_tokens: 4000,
		temperature: 0.7,
	});
	const p = extractJson(res);
	if (!p.title || !Array.isArray(p.posts)) throw new Error("incomplete brief");

	const str = (s: any, d = "") => (typeof s === "string" && s.trim() ? s : d);
	const arr = (a: any): string[] => (Array.isArray(a) ? a.map((x) => String(x)).filter(Boolean) : []);
	const fb = fallbackBrief(prompt);

	const highlights: Highlight[] = (Array.isArray(p.highlights) ? p.highlights : [])
		.map((h: any) => ({ title: str(h?.title), body: str(h?.body) }))
		.filter((h: Highlight) => h.title)
		.slice(0, 4);
	const testimonials: Testimonial[] = (Array.isArray(p.testimonials) ? p.testimonials : [])
		.map((t: any) => ({ quote: str(t?.quote), author: str(t?.author, "Guest"), context: str(t?.context, "Customer") }))
		.filter((t: Testimonial) => t.quote)
		.slice(0, 3);
	const cats = arr(p.categories).slice(0, 3);
	const posts: BriefPost[] = (Array.isArray(p.posts) ? p.posts : []).slice(0, 4).map((x: any) => ({
		title: str(x.title, "News"),
		excerpt: str(x.excerpt),
		heading: str(x.heading),
		paragraphs: arr(x.paragraphs),
		imageKeywords: str(x.imageKeywords) || str(p.heroKeywords) || (cats[0] ?? "storefront"),
	}));

	const chosenTemplate =
		typeof p.template === "string" && templateById(p.template).id === p.template
			? p.template
			: pickTemplateByKeywords(`${prompt} ${p.title} ${p.tagline ?? ""}`);

	return {
		title: String(p.title).slice(0, 60),
		tagline: str(p.tagline, fb.tagline).slice(0, 160),
		template: chosenTemplate,
		accent: isHex(p.accent) ? p.accent : fb.accent,
		accentHover: isHex(p.accentHover) ? p.accentHover : fb.accentHover,
		colorMode: p.colorMode === "dark" ? "dark" : "light",
		heroHeadline: str(p.heroHeadline, String(p.title)),
		heroSubhead: str(p.heroSubhead, str(p.tagline, fb.heroSubhead)),
		ctaLabel: str(p.ctaLabel, "Visit Us"),
		heroKeywords: str(p.heroKeywords, cats[0] ?? "storefront"),
		introHeading: str(p.introHeading, fb.introHeading),
		introText: str(p.introText, fb.introText),
		highlights: highlights.length ? highlights : fb.highlights,
		testimonials: testimonials.length ? testimonials : fb.testimonials,
		visit: {
			heading: str(p.visit?.heading, fb.visit.heading),
			text: str(p.visit?.text, fb.visit.text),
			hours: str(p.visit?.hours, fb.visit.hours),
			location: str(p.visit?.location, fb.visit.location),
		},
		about: {
			heading: str(p.about?.heading, "Our story"),
			paragraphs: arr(p.about?.paragraphs).length ? arr(p.about?.paragraphs) : fb.about.paragraphs,
		},
		categories: cats.length ? cats : fb.categories,
		posts: posts.length ? posts : fb.posts,
		footerBlurb: str(p.footerBlurb, str(p.tagline, fb.footerBlurb)),
	};
}

export async function generateSiteBrief(env: Env, prompt: string): Promise<SiteBrief> {
	let brief: SiteBrief | null = null;
	for (let attempt = 0; attempt < 2 && !brief; attempt++) {
		try {
			brief = await generateOnce(env, prompt);
		} catch (err) {
			console.error(`brief attempt ${attempt + 1} failed:`, err);
		}
	}
	if (!brief) brief = fallbackBrief(prompt);
	await resolveImages(env, brief);
	return brief;
}

// ---------------------------------------------------------------------------
// SQL: seed a complete business site into the per-site D1.
// ---------------------------------------------------------------------------
export function briefToSql(brief: SiteBrief): string {
	const esc = (s: string) => String(s).replace(/'/g, "''");
	const jval = (v: unknown) => `'${esc(JSON.stringify(v))}'`; // option value = JSON-encoded
	const now = Date.now();
	const ts = (offsetDays = 0) => new Date(now - offsetDays * 86400000).toISOString().replace("T", " ").slice(0, 19);
	keyCounter = 0;

	const L: string[] = ["PRAGMA defer_foreign_keys=true;"];
	const opt = (k: string, v: unknown) => L.push(`INSERT OR REPLACE INTO options (name,value) VALUES ('${k}', ${jval(v)});`);

	const heroImage = brief.heroImageUrl || imageUrl(brief.heroKeywords, "hero-" + brief.title);
	const gallery =
		brief.galleryUrls && brief.galleryUrls.length
			? brief.galleryUrls
			: brief.posts.slice(0, 4).map((p, i) => imageUrl(p.imageKeywords, "gal-" + i + p.title));

	// settings + branding
	opt("site:title", brief.title);
	opt("site:tagline", brief.tagline);
	opt("site:brand_accent", brief.accent);
	opt("site:brand_accent_hover", brief.accentHover);
	opt("site:color_mode", brief.colorMode);
	opt("site:theme", brief.template);
	// marketing homepage content
	opt("site:hero_headline", brief.heroHeadline);
	opt("site:hero_subhead", brief.heroSubhead);
	opt("site:cta_label", brief.ctaLabel);
	opt("site:cta_url", "#visit");
	opt("site:hero_image", heroImage);
	opt("site:intro_heading", brief.introHeading);
	opt("site:intro_text", brief.introText);
	opt("site:highlights", brief.highlights);
	opt("site:testimonials", brief.testimonials);
	opt("site:gallery", gallery);
	opt("site:visit_heading", brief.visit.heading);
	opt("site:visit_text", brief.visit.text);
	opt("site:hours", brief.visit.hours);
	opt("site:location", brief.visit.location);

	// taxonomy defs (idempotent)
	L.push(
		`INSERT OR IGNORE INTO _emdash_taxonomy_defs (id,name,label,label_singular,hierarchical,collections,locale,translation_group) VALUES ('taxdef_category','category','Categories','Category',1,'["posts"]','en','taxdef_category');`,
	);
	L.push("DELETE FROM content_taxonomies;", "DELETE FROM taxonomies WHERE name='category';", "DELETE FROM ec_posts;", "DELETE FROM ec_pages WHERE slug='about';");

	const catId = new Map<string, string>();
	for (const c of brief.categories) {
		const id = ulid();
		catId.set(c, id);
		L.push(
			`INSERT INTO taxonomies (id,name,slug,label,parent_id,data,locale,translation_group) VALUES ('${id}','category','${slugify(c)}','${esc(c)}',NULL,'{}','en','${id}');`,
		);
	}

	// about page
	const aboutId = ulid();
	const aboutContent = JSON.stringify(blocks(brief.about.paragraphs, brief.about.heading));
	L.push(
		`INSERT INTO ec_pages (id,slug,status,created_at,updated_at,published_at,version,locale,title,content) VALUES ('${aboutId}','about','published','${ts()}','${ts()}','${ts()}',1,'en','About','${esc(aboutContent)}');`,
	);

	// posts (secondary "latest news")
	brief.posts.forEach((post, i) => {
		const id = ulid();
		const slug = `${slugify(post.title)}-${i}`;
		const img = JSON.stringify({ src: post.imageUrl || imageUrl(post.imageKeywords, slug), alt: post.title, width: 1200, height: 800 });
		const content = JSON.stringify(blocks(post.paragraphs, post.heading));
		L.push(
			`INSERT INTO ec_posts (id,slug,status,created_at,updated_at,published_at,version,locale,title,featured_image,content,excerpt) VALUES ('${id}','${slug}','published','${ts(i)}','${ts(i)}','${ts(i)}',1,'en','${esc(post.title)}','${esc(img)}','${esc(content)}','${esc(post.excerpt)}');`,
		);
		const cid = catId.get(brief.categories[0]);
		if (cid) L.push(`INSERT OR IGNORE INTO content_taxonomies (collection,entry_id,taxonomy_id) VALUES ('posts','${id}','${cid}');`);
	});

	// primary menu (force known id)
	L.push(
		"DELETE FROM _emdash_menu_items WHERE menu_id IN (SELECT id FROM _emdash_menus WHERE name='primary');",
		"DELETE FROM _emdash_menus WHERE name='primary';",
		`INSERT INTO _emdash_menus (id,name,label,locale,translation_group) VALUES ('menu_primary','primary','Primary Navigation','en','menu_primary');`,
	);
	const items = [
		{ label: "Home", url: "/" },
		{ label: "About", url: "/pages/about" },
		{ label: "News", url: "/posts" },
		{ label: brief.ctaLabel, url: "#visit" },
	];
	items.forEach((it, i) =>
		L.push(
			`INSERT INTO _emdash_menu_items (id,menu_id,parent_id,sort_order,type,custom_url,label,locale,translation_group) VALUES ('${ulid()}','menu_primary',NULL,${i},'custom','${esc(it.url)}','${esc(it.label)}','en','${ulid()}');`,
		),
	);

	// footer about widget
	L.push(
		`INSERT OR IGNORE INTO _emdash_widget_areas (id,name,label) VALUES ('wa_footer','footer','Footer');`,
		`DELETE FROM _emdash_widgets WHERE area_id IN (SELECT id FROM _emdash_widget_areas WHERE name='footer') AND title='About';`,
		`INSERT INTO _emdash_widgets (id,area_id,sort_order,type,title,content) SELECT '${ulid()}', id, 0, 'html', 'About', '${esc(`<p>${esc(brief.footerBlurb)}</p>`)}' FROM _emdash_widget_areas WHERE name='footer';`,
	);

	return L.join("\n");
}

// ---------------------------------------------------------------------------
// Edit interface — interpret a chat message into a site change, applied live.
// ---------------------------------------------------------------------------
export interface EditAction {
	action: "set_accent" | "set_text" | "set_template" | "add_post" | "none";
	params: Record<string, any>;
	reply: string;
}

const EDIT_TEXT_FIELDS = new Set([
	"title",
	"tagline",
	"hero_headline",
	"hero_subhead",
	"intro_heading",
	"intro_text",
	"visit_heading",
	"visit_text",
	"hours",
	"location",
	"cta_label",
]);

function darken(hex: string, factor = 0.82): string {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
	if (!m) return hex;
	const n = parseInt(m[1], 16);
	const r = Math.round(((n >> 16) & 255) * factor);
	const g = Math.round(((n >> 8) & 255) * factor);
	const b = Math.round((n & 255) * factor);
	return "#" + [r, g, b].map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, "0")).join("");
}

export async function interpretEdit(env: Env, message: string): Promise<EditAction> {
	const system = [
		"You are an assistant that edits a live small-business website from a chat message.",
		"Map the user's request to ONE action and respond with STRICT JSON only (no markdown).",
		"Actions:",
		'- set_accent: change the brand/accent color. params: { "hex": "#rrggbb" }. Convert color names to hex.',
		'- set_text: change a text field. params: { "field": one of [title, tagline, hero_headline, hero_subhead, intro_heading, intro_text, visit_heading, visit_text, hours, location, cta_label], "value": string }',
		`- set_template: switch the visual template. params: { "id": one of [${TEMPLATES.map((t) => t.id).join(", ")}] }`,
		'- add_post: add a blog/news post. params: { "title": string, "excerpt": string, "paragraphs": [string, string, string], "imageKeywords": string }',
		'- none: if the request is unclear or unsupported. params: {}',
		'Always include a short, friendly "reply" describing what you did (or a clarifying question for none).',
		'Response shape: { "action": string, "params": object, "reply": string }',
	].join("\n");

	let parsed: any;
	try {
		const res: any = await env.AI.run(MODEL as any, {
			messages: [
				{ role: "system", content: system },
				{ role: "user", content: message },
			],
			max_tokens: 1500,
			temperature: 0.3,
		});
		parsed = extractJson(res);
	} catch (err) {
		console.error("interpretEdit failed:", err);
		return { action: "none", params: {}, reply: "Sorry — I couldn't process that. Try rephrasing." };
	}

	const action = String(parsed.action || "none");
	const params = parsed.params && typeof parsed.params === "object" ? parsed.params : {};
	const reply = typeof parsed.reply === "string" ? parsed.reply : "Done.";

	// Validate
	if (action === "set_accent" && isHex(params.hex)) return { action, params: { hex: params.hex }, reply };
	if (action === "set_text" && EDIT_TEXT_FIELDS.has(String(params.field)) && typeof params.value === "string")
		return { action, params: { field: params.field, value: params.value }, reply };
	if (action === "set_template" && templateById(params.id).id === params.id) return { action, params: { id: params.id }, reply };
	if (action === "add_post" && typeof params.title === "string")
		return {
			action,
			params: {
				title: params.title,
				excerpt: typeof params.excerpt === "string" ? params.excerpt : "",
				paragraphs: Array.isArray(params.paragraphs) ? params.paragraphs.map(String).filter(Boolean) : [],
				imageKeywords: typeof params.imageKeywords === "string" ? params.imageKeywords : params.title,
			},
			reply,
		};
	return { action: "none", params: {}, reply: reply || "I can change colors, text, templates, or add a post. What would you like?" };
}

// Convert a validated EditAction into D1 statements ({ sql, params }) to run.
export function editActionToStatements(a: EditAction): { sql: string; params: any[] }[] {
	const opt = (name: string, value: unknown) => ({
		sql: "INSERT OR REPLACE INTO options (name,value) VALUES (?, ?)",
		params: [name, JSON.stringify(value)],
	});
	switch (a.action) {
		case "set_accent":
			return [opt("site:brand_accent", a.params.hex), opt("site:brand_accent_hover", darken(a.params.hex))];
		case "set_text":
			return [opt(`site:${a.params.field}`, a.params.value)];
		case "set_template":
			return [opt("site:theme", a.params.id)];
		case "add_post": {
			keyCounter = 0;
			const id = ulid();
			const slug = `${slugify(a.params.title)}-${Math.random().toString(36).slice(2, 6)}`;
			const now = new Date().toISOString().replace("T", " ").slice(0, 19);
			const content = JSON.stringify(blocks(a.params.paragraphs.length ? a.params.paragraphs : [a.params.excerpt || a.params.title]));
			const img = JSON.stringify({ src: imageUrl(a.params.imageKeywords, slug), alt: a.params.title, width: 1200, height: 800 });
			return [
				{
					sql: "INSERT INTO ec_posts (id,slug,status,created_at,updated_at,published_at,version,locale,title,featured_image,content,excerpt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
					params: [id, slug, "published", now, now, now, 1, "en", a.params.title, img, content, a.params.excerpt || ""],
				},
			];
		}
		default:
			return [];
	}
}
