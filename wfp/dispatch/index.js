// Dynamic dispatch router for the EmDash sites dispatch namespace.
// Routing:
//   - Production: <site>.sites.scottwebsites.com  -> script "<site>"
//   - Testing:    <anything>/__s/<site>/<rest>     -> script "<site>" (rest preserved)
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
      // subdomain label: <label>.sites.scottwebsites.com
      const host = url.hostname;
      if (host.endsWith(".sites.scottwebsites.com")) {
        scriptName = host.slice(0, host.indexOf(".sites.scottwebsites.com"));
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
