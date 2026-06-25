// Lovable-style live editor: chat on the left, the live site on the right.
// Edits are interpreted by the agent and applied directly to the live site.

export function renderEditApp(site: { id: string; name: string; url: string }): string {
	const name = site.name.replace(/</g, "&lt;");
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Edit · ${name}</title>
<style>
  :root {
    --bg:#0b1020; --panel:#11162a; --panel-2:#161c33; --border:#232b46;
    --text:#e8ecf7; --muted:#97a1bd; --accent:#5b8cff; --accent-2:#8a6bff;
    --bubble-user:#2a3566; --bubble-ai:#161c33;
  }
  * { box-sizing:border-box; }
  html,body { margin:0; height:100%; }
  body { font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Inter,sans-serif; color:var(--text); background:var(--bg); -webkit-font-smoothing:antialiased; }
  .layout { display:grid; grid-template-columns: 400px 1fr; height:100vh; }

  /* Chat panel */
  .chat { display:flex; flex-direction:column; min-height:0; border-right:1px solid var(--border); background:var(--panel); }
  .chat-head { display:flex; align-items:center; gap:10px; padding:14px 16px; border-bottom:1px solid var(--border); }
  .chat-head a.back { color:var(--muted); text-decoration:none; font-size:13px; border:1px solid var(--border); border-radius:8px; padding:5px 9px; }
  .chat-head a.back:hover { color:var(--text); }
  .chat-head .t { font-weight:700; letter-spacing:-.01em; }
  .chat-head .t small { display:block; color:var(--muted); font-weight:500; font-size:12px; }
  .msgs { flex:1; overflow-y:auto; padding:18px 16px; display:flex; flex-direction:column; gap:14px; }
  .msg { max-width:90%; padding:11px 14px; border-radius:14px; font-size:14px; line-height:1.5; white-space:pre-wrap; }
  .msg.user { align-self:flex-end; background:var(--bubble-user); border-bottom-right-radius:4px; }
  .msg.ai { align-self:flex-start; background:var(--bubble-ai); border:1px solid var(--border); border-bottom-left-radius:4px; }
  .msg.ai.applied { border-color:#1d5b46; }
  .msg .tag { display:inline-block; font-size:11px; color:#34d399; margin-top:6px; }
  .typing { align-self:flex-start; color:var(--muted); font-size:13px; padding:4px 6px; }
  .chips { display:flex; flex-wrap:wrap; gap:8px; padding:0 16px 12px; }
  .chip { font-size:12.5px; color:var(--muted); border:1px solid var(--border); background:var(--panel-2); border-radius:999px; padding:7px 12px; cursor:pointer; }
  .chip:hover { color:var(--text); border-color:var(--accent); }
  .composer { padding:12px 16px 16px; border-top:1px solid var(--border); }
  .composer form { display:flex; gap:8px; }
  textarea { flex:1; resize:none; background:var(--panel-2); border:1px solid var(--border); color:var(--text); border-radius:10px; padding:11px 12px; font-size:14px; font-family:inherit; outline:none; min-height:46px; max-height:140px; }
  textarea:focus { border-color:var(--accent); box-shadow:0 0 0 3px #5b8cff33; }
  .send { appearance:none; border:0; cursor:pointer; background:linear-gradient(135deg,var(--accent),var(--accent-2)); color:#fff; border-radius:10px; padding:0 16px; font-weight:600; font-size:14px; }
  .send[disabled] { opacity:.5; cursor:default; }
  .hint { color:var(--muted); font-size:11.5px; margin-top:8px; text-align:center; }

  /* Preview panel */
  .preview { display:flex; flex-direction:column; min-width:0; background:var(--bg); }
  .pv-bar { display:flex; align-items:center; gap:10px; padding:10px 14px; border-bottom:1px solid var(--border); }
  .urlbar { flex:1; background:var(--panel); border:1px solid var(--border); border-radius:999px; padding:8px 14px; color:var(--muted); font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .pv-bar button, .pv-bar a { background:var(--panel); border:1px solid var(--border); color:var(--text); border-radius:8px; padding:7px 10px; font-size:13px; cursor:pointer; text-decoration:none; }
  .pv-bar button:hover, .pv-bar a:hover { border-color:var(--accent); }
  .frame-wrap { flex:1; position:relative; background:#fff; }
  iframe { width:100%; height:100%; border:0; display:block; background:#fff; }
  .reloading { position:absolute; inset:0; display:none; align-items:center; justify-content:center; background:rgba(11,16,32,.55); color:#fff; font-size:14px; }
  .reloading.on { display:flex; }
  @media (max-width: 820px) { .layout { grid-template-columns:1fr; } .preview { display:none; } }
</style>
</head>
<body>
<div class="layout">
  <div class="chat">
    <div class="chat-head">
      <a class="back" href="/">← Dashboard</a>
      <div class="t">${name}<small>AI site editor · changes go live instantly</small></div>
    </div>
    <div class="msgs" id="msgs">
      <div class="msg ai">Hi! I can edit <b>${name}</b> for you. Try changing the brand color, rewriting the headline, switching templates, or adding a blog post — your changes apply to the live site on the right.</div>
    </div>
    <div class="chips" id="chips"></div>
    <div class="composer">
      <form id="form">
        <textarea id="input" placeholder="Describe a change…  e.g. &quot;make the accent forest green&quot;" autocomplete="off"></textarea>
        <button class="send" id="send" type="submit">Send</button>
      </form>
      <div class="hint">Powered by Workers AI · edits apply directly to the live site</div>
    </div>
  </div>
  <div class="preview">
    <div class="pv-bar">
      <button id="refresh" title="Refresh">⟳</button>
      <div class="urlbar">${site.url.replace(/^https:\/\//, "")}</div>
      <a href="${site.url}" target="_blank" rel="noopener">Open ↗</a>
    </div>
    <div class="frame-wrap">
      <iframe id="frame" src="${site.url}"></iframe>
      <div class="reloading" id="reloading">Applying your change…</div>
    </div>
  </div>
</div>
<script>
const SITE = ${JSON.stringify(site.id)};
const BASE_URL = ${JSON.stringify(site.url)};
const $ = (s) => document.querySelector(s);
const msgs = $("#msgs"), input = $("#input"), form = $("#form"), send = $("#send");
const frame = $("#frame"), reloading = $("#reloading");

const EXAMPLES = [
  "Change the accent color to forest green",
  "Rewrite the hero headline to be punchier",
  "Add a blog post about our fall specials",
  "Switch to the Bold (studio) template",
  "Update the hours to Mon–Sat 8am–8pm",
];

function addMsg(text, who, applied) {
  const d = document.createElement("div");
  d.className = "msg " + who + (applied ? " applied" : "");
  d.textContent = text;
  if (applied) { const t = document.createElement("span"); t.className = "tag"; t.textContent = "✓ applied to live site"; d.appendChild(document.createElement("br")); d.appendChild(t); }
  msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight;
  return d;
}
function typing(on) {
  let el = $("#typing");
  if (on) { if (!el) { el = document.createElement("div"); el.id = "typing"; el.className = "typing"; el.textContent = "Thinking…"; msgs.appendChild(el); msgs.scrollTop = msgs.scrollHeight; } }
  else if (el) el.remove();
}
function reloadFrame() {
  reloading.classList.add("on");
  setTimeout(() => { frame.src = BASE_URL + "?_=" + Date.now(); }, 700);
}
frame.addEventListener("load", () => reloading.classList.remove("on"));
$("#refresh").addEventListener("click", reloadFrame);

async function sendMessage(text) {
  if (!text.trim()) return;
  addMsg(text, "user");
  input.value = ""; send.disabled = true; typing(true);
  try {
    const r = await fetch("/api/edit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ site: SITE, message: text }) });
    const data = await r.json();
    typing(false);
    addMsg(data.reply || "Done.", "ai", !!data.applied);
    if (data.applied) reloadFrame();
  } catch (e) {
    typing(false); addMsg("Something went wrong. Please try again.", "ai");
  } finally { send.disabled = false; input.focus(); }
}

form.addEventListener("submit", (e) => { e.preventDefault(); sendMessage(input.value); });
input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input.value); } });

const chips = $("#chips");
for (const ex of EXAMPLES) { const c = document.createElement("div"); c.className = "chip"; c.textContent = ex; c.addEventListener("click", () => { input.value = ex; input.focus(); }); chips.appendChild(c); }
</script>
</body>
</html>`;
}
