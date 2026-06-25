// Single-page control-panel UI, served as one self-contained HTML document.
// Generic / white-label on purpose: this is what a hosting platform (WP Engine,
// Bluehost, Pantheon, …) would brand as their own.

export function renderApp(): string {
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Acme Hosting · Sites</title>
<style>
  :root {
    --bg: #0b1020;
    --bg-grad: radial-gradient(1200px 600px at 80% -10%, #1b2a5a55, transparent),
               radial-gradient(900px 500px at -10% 10%, #3b1d5a44, transparent);
    --panel: #11162a;
    --panel-2: #161c33;
    --border: #232b46;
    --text: #e8ecf7;
    --muted: #97a1bd;
    --accent: #5b8cff;
    --accent-2: #8a6bff;
    --good: #34d399;
    --warn: #fbbf24;
    --bad: #f87171;
    --radius: 14px;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; }
  body {
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Inter, sans-serif;
    color: var(--text);
    background: var(--bg-grad), var(--bg);
    -webkit-font-smoothing: antialiased;
  }
  a { color: inherit; }
  .wrap { max-width: 960px; margin: 0 auto; padding: 28px 20px 80px; }

  /* Top bar */
  .topbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 36px; }
  .brand { display: flex; align-items: center; gap: 12px; font-weight: 700; letter-spacing: -0.02em; font-size: 18px; }
  .logo { width: 30px; height: 30px; border-radius: 9px; background: linear-gradient(135deg, var(--accent), var(--accent-2)); box-shadow: 0 6px 20px #5b8cff44; }
  .badge-cf { font-size: 11px; font-weight: 600; color: var(--muted); border: 1px solid var(--border); border-radius: 999px; padding: 4px 10px; }
  .who { display: flex; align-items: center; gap: 14px; font-size: 13px; color: var(--muted); }
  .who button { background: none; border: 1px solid var(--border); color: var(--muted); border-radius: 8px; padding: 6px 10px; cursor: pointer; font-size: 12px; }
  .who button:hover { color: var(--text); border-color: #38456f; }

  /* Login */
  .login { max-width: 420px; margin: 8vh auto 0; }
  .login .logo-big { width: 54px; height: 54px; border-radius: 14px; background: linear-gradient(135deg, var(--accent), var(--accent-2)); margin-bottom: 22px; box-shadow: 0 10px 40px #5b8cff55; }
  .login h1 { font-size: 26px; letter-spacing: -0.03em; margin: 0 0 8px; }
  .login p { color: var(--muted); margin: 0 0 26px; line-height: 1.5; }
  .field { display: flex; flex-direction: column; gap: 8px; }
  label { font-size: 13px; color: var(--muted); }
  input, textarea {
    width: 100%; background: var(--panel); border: 1px solid var(--border); color: var(--text);
    border-radius: 10px; padding: 13px 14px; font-size: 15px; font-family: inherit; outline: none;
  }
  input:focus, textarea:focus { border-color: var(--accent); box-shadow: 0 0 0 3px #5b8cff33; }
  .btn {
    appearance: none; border: 0; cursor: pointer; font-family: inherit; font-weight: 600;
    background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: white;
    border-radius: 10px; padding: 13px 18px; font-size: 15px; transition: transform .05s ease, filter .2s ease;
  }
  .btn:hover { filter: brightness(1.08); }
  .btn:active { transform: translateY(1px); }
  .btn[disabled] { opacity: .55; cursor: default; filter: none; }
  .btn-ghost { background: var(--panel); border: 1px solid var(--border); color: var(--text); }
  .err { color: var(--bad); font-size: 13px; min-height: 18px; margin-top: 6px; }

  /* Section heading */
  .sec-head { display: flex; align-items: center; justify-content: space-between; margin: 0 0 16px; }
  .sec-head h2 { font-size: 15px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); font-weight: 600; margin: 0; }

  /* Create */
  .create { background: linear-gradient(180deg, var(--panel-2), var(--panel)); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; margin-bottom: 28px; }
  .create .row { display: flex; gap: 12px; align-items: center; }
  .create .prompt-area { display: none; margin-top: 14px; }
  .create.open .prompt-area { display: block; }
  .create.open .intro { display: none; }
  .intro { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .intro .t { font-weight: 600; font-size: 16px; }
  .intro .s { color: var(--muted); font-size: 13px; margin-top: 3px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .chip { font-size: 12.5px; color: var(--muted); border: 1px solid var(--border); background: var(--panel); border-radius: 999px; padding: 7px 12px; cursor: pointer; }
  .chip:hover { color: var(--text); border-color: var(--accent); }
  .actions { display: flex; gap: 10px; margin-top: 14px; }

  /* Cards / list */
  .list { display: flex; flex-direction: column; gap: 12px; }
  .card {
    display: flex; align-items: center; gap: 16px; background: var(--panel);
    border: 1px solid var(--border); border-radius: var(--radius); padding: 16px 18px;
  }
  .card .fav { width: 40px; height: 40px; border-radius: 10px; background: var(--panel-2); border: 1px solid var(--border); display: grid; place-items: center; font-size: 18px; flex: none; }
  .card .grow { flex: 1; min-width: 0; }
  .card .name { font-weight: 600; font-size: 15.5px; display: flex; align-items: center; gap: 10px; }
  .card .url { color: var(--muted); font-size: 13px; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { color: var(--muted); font-size: 12px; display: flex; gap: 14px; flex: none; }
  .pill { font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--border); }
  .pill.emdash { color: #c7b6ff; border-color: #4a3d7a; background: #221a3e; }
  .pill.wp { color: #8fb6ff; border-color: #2c3a63; background: #161f3a; }
  .pill.live { color: var(--good); border-color: #1d5b46; background: #0f2b22; }
  .pill.tpl { color: #ffd9a8; border-color: #5b4422; background: #2b2010; }
  .pill.err { color: var(--bad); border-color: #5b1d1d; background: #2b0f0f; }
  .open-btn { text-decoration: none; }
  .card-actions { display: flex; gap: 8px; flex: none; align-items: center; }

  /* Provisioning card */
  .prov { border-color: #34407a; background: linear-gradient(180deg, #161d39, var(--panel)); }
  .spinner { width: 18px; height: 18px; border-radius: 50%; border: 2.5px solid #ffffff33; border-top-color: var(--accent); animation: spin .8s linear infinite; flex: none; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .prov .step { color: var(--muted); font-size: 13px; margin-top: 4px; }
  .bar { height: 4px; background: #ffffff14; border-radius: 999px; overflow: hidden; margin-top: 12px; }
  .bar > i { display: block; height: 100%; width: 12%; background: linear-gradient(90deg, var(--accent), var(--accent-2)); border-radius: 999px; transition: width .6s ease; }

  .hint { color: var(--muted); font-size: 12.5px; margin-top: 28px; text-align: center; line-height: 1.6; }
  .hidden { display: none !important; }
</style>
</head>
<body>
<div class="wrap">

  <!-- LOGIN VIEW -->
  <div id="login" class="login hidden">
    <div class="logo-big"></div>
    <h1>Acme Hosting</h1>
    <p>Sign in to your hosting dashboard. Enter the email tied to your account to see your sites.</p>
    <div class="field">
      <label for="email">Email address</label>
      <input id="email" type="email" placeholder="you@example.com" autocomplete="email" />
    </div>
    <div class="err" id="loginErr"></div>
    <div style="margin-top:16px;">
      <button class="btn" id="loginBtn" style="width:100%;">Continue</button>
    </div>
    <p class="hint">No password needed for this demo — each email opens its own workspace.</p>
  </div>

  <!-- APP VIEW -->
  <div id="app" class="hidden">
    <div class="topbar">
      <div class="brand">
        <div class="logo"></div>
        Acme Hosting
        <span class="badge-cf">⚡ Powered by EmDash on Cloudflare</span>
      </div>
      <div class="who">
        <span id="whoEmail"></span>
        <button id="logoutBtn">Sign out</button>
      </div>
    </div>

    <div class="sec-head"><h2>Your sites</h2></div>

    <!-- Create -->
    <div class="create" id="create">
      <div class="intro">
        <div>
          <div class="t">Create a new website</div>
          <div class="s">Describe what you want — we'll generate a live EmDash site in seconds.</div>
        </div>
        <button class="btn" id="newBtn">+ New website</button>
      </div>
      <div class="prompt-area">
        <div class="field">
          <label for="prompt">Describe your website</label>
          <textarea id="prompt" rows="3" placeholder="e.g. A cozy coffee shop in Portland with a blog about single-origin beans and brewing guides"></textarea>
        </div>
        <div class="chips" id="chips"></div>
        <div class="err" id="createErr"></div>
        <div class="actions">
          <button class="btn" id="buildBtn">Generate site</button>
          <button class="btn btn-ghost" id="cancelBtn">Cancel</button>
        </div>
      </div>
    </div>

    <!-- Live + provisioning sites -->
    <div class="list" id="myList"></div>

    <div class="sec-head" style="margin-top:34px;"><h2>Existing WordPress sites</h2></div>
    <div class="list" id="demoList"></div>

    <p class="hint">This is a demo of an agent-native hosting experience. New sites are real EmDash CMS instances deployed to Cloudflare Workers for Platforms — isolated per-tenant Workers with their own database, provisioned in seconds with no build step.</p>
  </div>
</div>

<script>
const $ = (s) => document.querySelector(s);
const EXAMPLES = [
  "A modern bakery in Austin with an online menu and a blog",
  "A personal portfolio for a freelance photographer",
  "A SaaS marketing site for an AI note-taking app",
  "A neighborhood book club with event listings and reviews",
];
let polling = {};

function show(view) {
  $("#login").classList.toggle("hidden", view !== "login");
  $("#app").classList.toggle("hidden", view !== "app");
}

async function api(path, opts) {
  const r = await fetch(path, { headers: { "content-type": "application/json" }, ...opts });
  let data = {};
  try { data = await r.json(); } catch {}
  return { ok: r.ok, status: r.status, data };
}

function favicon(name) {
  const e = ["🥐","📷","📝","📚","🌱","☕","🛍️","🏔️","🎧","🍷","🏛️","🧁"];
  let h = 0; for (const c of name) h = (h*31 + c.charCodeAt(0)) >>> 0;
  return e[h % e.length];
}

function emdashCard(site) {
  const div = document.createElement("div");
  div.className = "card";
  div.dataset.id = site.id;
  if (site.status === "ready") {
    const adminUrl = site.url.replace(/\\/$/, "") + "/_emdash/admin";
    div.innerHTML = \`
      <div class="fav">\${favicon(site.name)}</div>
      <div class="grow">
        <div class="name">\${escapeHtml(site.name)} <span class="pill emdash">EmDash</span> \${site.template ? '<span class="pill tpl">'+escapeHtml(site.template)+' template</span>' : ''} <span class="pill live">● Live</span></div>
        <div class="url">\${escapeHtml(site.url.replace(/\\/_emdash.*$/, "").replace("https://",""))} · "\${escapeHtml(site.prompt)}"</div>
      </div>
      <div class="card-actions">
        <a class="btn open-btn" target="_blank" rel="noopener" href="/edit?site=\${site.id}">✨ Edit</a>
        <a class="btn btn-ghost open-btn" target="_blank" rel="noopener" href="\${adminUrl}">Admin</a>
        <a class="btn btn-ghost open-btn" target="_blank" rel="noopener" href="\${site.url}">Open site →</a>
      </div>\`;
  } else if (site.status === "error") {
    div.innerHTML = \`
      <div class="fav">⚠️</div>
      <div class="grow">
        <div class="name">\${escapeHtml(site.name)} <span class="pill err">Failed</span></div>
        <div class="url">\${escapeHtml(site.error || "Provisioning failed")}</div>
      </div>\`;
  } else {
    div.className = "card prov";
    div.innerHTML = \`
      <div class="spinner"></div>
      <div class="grow">
        <div class="name">Building "\${escapeHtml(site.prompt)}" \${site.template ? '<span class="pill tpl">'+escapeHtml(site.template)+' template</span>' : ''}</div>
        <div class="step">\${escapeHtml(site.step || "Starting…")}</div>
        <div class="bar"><i style="width:\${stepPct(site.step)}%"></i></div>
      </div>\`;
  }
  return div;
}

function stepPct(step) {
  const map = ["Allocating","Restoring","Generating","Booting","Waiting","Exposing","Live"];
  const i = map.findIndex(k => (step||"").startsWith(k));
  return i < 0 ? 8 : Math.round(((i+1)/map.length)*100);
}

function demoCard(s) {
  const div = document.createElement("div");
  div.className = "card";
  div.innerHTML = \`
    <div class="fav">\${favicon(s.name)}</div>
    <div class="grow">
      <div class="name">\${escapeHtml(s.name)} <span class="pill wp">WordPress</span></div>
      <div class="url">\${escapeHtml(s.url.replace("https://",""))}</div>
    </div>
    <div class="meta"><span>\${escapeHtml(s.tag)}</span><span>\${escapeHtml(s.visits)}</span><span>\${escapeHtml(s.engine)}</span></div>\`;
  return div;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","'":"&#39;"}[c]));
}

async function loadSites() {
  const { ok, data } = await api("/api/sites");
  if (!ok) return;
  const my = $("#myList");
  my.innerHTML = "";
  if (!data.sites.length) {
    my.innerHTML = '<div class="card" style="color:var(--muted);justify-content:center;">No EmDash sites yet — create one above.</div>';
  }
  for (const site of data.sites) {
    my.appendChild(emdashCard(site));
    if (site.status === "provisioning" && !polling[site.id]) pollSite(site.id);
  }
  const demo = $("#demoList");
  demo.innerHTML = "";
  for (const s of data.demoSites) demo.appendChild(demoCard(s));
}

function pollSite(id) {
  polling[id] = setInterval(async () => {
    const { ok, data } = await api("/api/sites/" + id);
    if (!ok) return;
    const card = document.querySelector('.card[data-id="' + id + '"]');
    const fresh = emdashCard(data.site);
    if (card) card.replaceWith(fresh);
    if (data.site.status !== "provisioning") {
      clearInterval(polling[id]);
      delete polling[id];
    }
  }, 2000);
}

// --- events ---
$("#loginBtn").addEventListener("click", doLogin);
$("#email").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
async function doLogin() {
  const email = $("#email").value.trim();
  $("#loginErr").textContent = "";
  const { ok, data } = await api("/api/login", { method: "POST", body: JSON.stringify({ email }) });
  if (!ok) { $("#loginErr").textContent = data.error || "Login failed."; return; }
  $("#whoEmail").textContent = data.email;
  show("app");
  loadSites();
}

$("#logoutBtn").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" });
  for (const k in polling) clearInterval(polling[k]);
  polling = {};
  show("login");
});

$("#newBtn").addEventListener("click", () => $("#create").classList.add("open"));
$("#cancelBtn").addEventListener("click", () => $("#create").classList.remove("open"));

$("#buildBtn").addEventListener("click", async () => {
  const prompt = $("#prompt").value.trim();
  $("#createErr").textContent = "";
  if (prompt.length < 3) { $("#createErr").textContent = "Describe the site you want to build."; return; }
  $("#buildBtn").disabled = true;
  $("#buildBtn").textContent = "Generating…";
  const { ok, data } = await api("/api/sites", { method: "POST", body: JSON.stringify({ prompt }) });
  $("#buildBtn").disabled = false;
  $("#buildBtn").textContent = "Generate site";
  if (!ok) { $("#createErr").textContent = data.error || "Could not start build."; return; }
  $("#prompt").value = "";
  $("#create").classList.remove("open");
  await loadSites();
});

// chips
const chipWrap = $("#chips");
for (const ex of EXAMPLES) {
  const c = document.createElement("div");
  c.className = "chip";
  c.textContent = ex;
  c.addEventListener("click", () => { $("#prompt").value = ex; });
  chipWrap.appendChild(c);
}

// boot
(async () => {
  const { ok, data } = await api("/api/me");
  if (ok && data.authenticated) {
    $("#whoEmail").textContent = data.email;
    show("app");
    loadSites();
  } else {
    show("login");
  }
})();
</script>
</body>
</html>`;
}
