// Dynamic dispatch router for the EmDash sites dispatch namespace.
// Routing:
//   - Production: <site>.<SITE_HOST_SUFFIX>      -> script "<site>"
//   - Testing:   <anything>/__s/<site>/<rest>    -> script "<site>" (rest preserved)
// Set SITE_HOST_SUFFIX in wrangler.jsonc vars (e.g. "sites.yourdomain.com").
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let scriptName, fwdUrl;

    const m = url.pathname.match(/^\/__s\/([a-z0-9][a-z0-9-]*)(\/.*)?$/);
    if (m) {
      scriptName = m[1];
      const u = new URL(request.url);
      u.pathname = m[2] || "/";
      fwdUrl = u.toString();
    } else {
      const host = url.hostname;
      const suffix = (env.SITE_HOST_SUFFIX || "").trim();
      if (suffix && host.endsWith("." + suffix)) {
        scriptName = host.slice(0, host.length - suffix.length - 1);
      } else {
        scriptName = host.split(".")[0];
      }
      fwdUrl = request.url;
    }

    if (!scriptName) return new Response("No site specified", { status: 404 });
    try {
      const userWorker = env.DISPATCHER.get(scriptName);
      return await userWorker.fetch(new Request(fwdUrl, request));
    } catch (e) {
      if (String(e?.message || e).includes("Worker not found")) {
        return new Response(`No such site: ${scriptName}`, { status: 404 });
      }
      return new Response(`dispatch error: ${e.message}`, { status: 502 });
    }
  },
};
