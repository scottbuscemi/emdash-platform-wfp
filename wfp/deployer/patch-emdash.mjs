// Patches applied to the installed `emdash` package before building the bundle.
// Idempotent: re-running is a no-op. Each patch warns (doesn't fail) if its
// target isn't found, so an upstream EmDash change won't break the build silently
// — check the warnings.
//
// Usage: node patch-emdash.mjs <site-root>
import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || process.cwd();
const pkg = path.join(root, "node_modules", "emdash");

function patch(file, label, fn) {
	const p = path.join(pkg, file);
	if (!fs.existsSync(p)) {
		console.warn(`[patch-emdash] SKIP ${label}: ${file} not found`);
		return;
	}
	const before = fs.readFileSync(p, "utf8");
	const after = fn(before);
	if (after == null) {
		console.warn(`[patch-emdash] SKIP ${label}: target not found in ${file}`);
		return;
	}
	if (after === before) {
		console.log(`[patch-emdash] OK   ${label}: already applied`);
		return;
	}
	fs.writeFileSync(p, after);
	console.log(`[patch-emdash] DONE ${label}`);
}

// 1) Astro-7 compiler fix: HTML comments inside a JSX expression (PR #1613).
patch("src/components/EmDashMedia.astro", "EmDashMedia comment fix", (s) => {
	if (!s.includes("<!-- Custom component embeds")) return s.includes("emdash-media-component") ? s : null;
	return s
		.replace(/\s*<!-- Custom component embeds \(Mux player, etc\.\) require dynamic import -->/g, "")
		.replace(/\s*<!-- For now, show a placeholder - full implementation TBD -->/g, "");
});

// 2) Setup status: prefill the wizard's title/tagline from the per-site DB
//    settings (site:title / site:tagline) instead of the static bundle seed.
patch("dist/astro/routes/api/setup/status.mjs", "setup status prefill", (s) => {
	const anchor = "const seed = await loadUserSeed();";
	if (!s.includes(anchor)) return null;
	if (s.includes("__dbTitle")) return s; // already patched
	const inject = `const seed = await loadUserSeed();
		let __dbTitle, __dbTagline;
		try {
			const __pv = (r) => { if (!r) return void 0; try { return JSON.parse(r.value); } catch { return r.value; } };
			__dbTitle = __pv(await emdash.db.selectFrom("options").select("value").where("name", "=", "site:title").executeTakeFirst());
			__dbTagline = __pv(await emdash.db.selectFrom("options").select("value").where("name", "=", "site:tagline").executeTakeFirst());
		} catch {}`;
	let out = s.replace(anchor, inject);
	out = out
		.replace("title: seed.settings?.title", "title: __dbTitle ?? seed.settings?.title")
		.replace("tagline: seed.settings?.tagline", "tagline: __dbTagline ?? seed.settings?.tagline");
	return out;
});

// 3) Setup POST: generated sites are already fully seeded, so completing the
//    wizard must NOT re-apply the bundle's starter content (would add stray posts).
patch("dist/astro/routes/api/setup/index.mjs", "setup includeContent=false", (s) => {
	if (s.includes("includeContent: false")) return s;
	if (!s.includes("includeContent: body.includeContent")) return null;
	return s.replace("includeContent: body.includeContent", "includeContent: false");
});

// 3b) Allow the live site to be embedded in the Edit interface's iframe.
//     EmDash sets X-Frame-Options: SAMEORIGIN on public pages; drop it so the
//     platform editor (a different origin) can frame the preview.
patch("dist/astro/middleware.mjs", "allow iframe embedding", (s) => {
	if (s.includes('res.headers.delete("X-Frame-Options")')) return s;
	const m = 'res.headers.set("X-Frame-Options", "SAMEORIGIN")';
	if (!s.includes(m)) return null;
	return s.replace(m, 'res.headers.delete("X-Frame-Options")');
});

// 4) Demo: make sites read fresh from D1 so live edits (Edit interface) reflect
//    on reload. EmDash caches site settings in an isolate single-flight cache;
//    disable it (and the object cache) for this demo bundle. The chunk files are
//    content-hashed, so scan dist for the function and make it pass-through.
function patchScan(label, marker, fn) {
	const dir = path.join(pkg, "dist");
	let hit = false;
	const walk = (d) => {
		for (const e of fs.readdirSync(d, { withFileTypes: true })) {
			const fp = path.join(d, e.name);
			if (e.isDirectory()) walk(fp);
			else if (e.name.endsWith(".mjs")) {
				const s = fs.readFileSync(fp, "utf8");
				if (!s.includes(marker)) continue;
				const out = fn(s);
				if (out && out !== s) {
					fs.writeFileSync(fp, out);
					console.log(`[patch-emdash] DONE ${label} (${path.relative(pkg, fp)})`);
				} else {
					console.log(`[patch-emdash] OK   ${label}: already applied`);
				}
				hit = true;
			}
		}
	};
	if (fs.existsSync(dir)) walk(dir);
	if (!hit) console.warn(`[patch-emdash] SKIP ${label}: marker not found`);
}

patchScan("bypass isolate settings cache", "function singleFlightCached(cache, fetch, options = {}) {", (s) => {
	const m = "function singleFlightCached(cache, fetch, options = {}) {";
	if (s.includes(m + "\n\treturn fetch();")) return s;
	return s.replace(m, m + "\n\treturn fetch();");
});

patchScan("bypass object cache", "async function cachedQuery(options) {", (s) => {
	const m = "async function cachedQuery(options) {";
	if (s.includes(m + "\n\treturn options.load();")) return s;
	return s.replace(m, m + "\n\treturn options.load();");
});

console.log("[patch-emdash] complete");
