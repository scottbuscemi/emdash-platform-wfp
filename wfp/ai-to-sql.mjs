// Generate EmDash D1 seed SQL from a prompt via Workers AI (REST).
// Usage: node ai-to-sql.mjs "<prompt>" <out.sql>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const prompt = process.argv[2] || "A blog";
const out = process.argv[3] || "/tmp/ai.sql";
const ACCOUNT = "4b0308cd21af2c0b138f567f31809416";
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const token = fs
  .readFileSync(path.join(os.homedir(), "Library/Preferences/.wrangler/config/default.toml"), "utf8")
  .match(/oauth_token\s*=\s*"([^"]+)"/)[1];

const sys = [
  "You are a content strategist generating seed content for a new blog/site CMS.",
  "Respond with STRICT JSON only — no markdown, no commentary.",
  'Schema: { "title": string, "tagline": string, "posts": [ { "title": string, "excerpt": string, "heading": string, "paragraphs": [string,string,string] } ] }',
  "Rules: title is 1-4 words, a real brand-like name (not the raw prompt). tagline is one specific sentence. Generate 3 posts, each with 3 substantive paragraphs of real editorial content. excerpt is one sentence.",
].join("\n");

const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/${MODEL}`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
  body: JSON.stringify({
    messages: [{ role: "system", content: sys }, { role: "user", content: prompt }],
    max_tokens: 2800,
    temperature: 0.7,
  }),
}).then((r) => r.json());

const raw = res?.result?.response ?? res?.result?.choices?.[0]?.message?.content ?? "";
const text = typeof raw === "string" ? raw : JSON.stringify(raw);
const plan = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));

let k = 0;
const key = () => `k${k++}`;
const esc = (s) => String(s).replace(/'/g, "''");
const jstr = (s) => `'${esc(JSON.stringify(s))}'`; // for options values (JSON-encoded)

function blocks(p) {
  const out = [];
  const paras = p.paragraphs?.length ? p.paragraphs : [p.excerpt];
  const half = Math.ceil(paras.length / 2);
  for (const t of paras.slice(0, half))
    out.push({ _type: "block", style: "normal", children: [{ _type: "span", text: t, _key: key() }], _key: key() });
  if (p.heading)
    out.push({ _type: "block", style: "h2", children: [{ _type: "span", text: p.heading, _key: key() }], _key: key() });
  for (const t of paras.slice(half))
    out.push({ _type: "block", style: "normal", children: [{ _type: "span", text: t, _key: key() }], _key: key() });
  return out;
}
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60) || "post";
const id = () => "p" + Math.random().toString(36).slice(2, 12);
const now = new Date().toISOString().replace("T", " ").slice(0, 19);

let sql = "PRAGMA defer_foreign_keys=true;\nDELETE FROM ec_posts;\n";
sql += `INSERT OR REPLACE INTO options (name,value) VALUES ('site:title', ${jstr(plan.title)});\n`;
sql += `INSERT OR REPLACE INTO options (name,value) VALUES ('site:tagline', ${jstr(plan.tagline)});\n`;
plan.posts.slice(0, 4).forEach((p, i) => {
  const content = JSON.stringify(blocks(p));
  sql +=
    `INSERT INTO ec_posts (id,slug,status,created_at,updated_at,published_at,version,locale,title,content,excerpt) VALUES (` +
    `'${id()}','${slugify(p.title)}-${i}','published','${now}','${now}','${now}',1,'en','${esc(p.title)}','${esc(content)}','${esc(p.excerpt)}');\n`;
});
fs.writeFileSync(out, sql);
console.log(`title="${plan.title}" tagline="${plan.tagline}" posts=${plan.posts.length} -> ${out} (${sql.length} bytes)`);
