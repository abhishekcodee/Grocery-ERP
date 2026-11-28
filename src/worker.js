// Cloudflare Worker: serves the frontend from static/ and proxies the API to the Flask backend.
// Same-origin proxying keeps the login cookie first-party, so no CORS setup is needed.
const PROXY = /^\/(api|invoice|print)(\/|$)/;

function json(status, error) {
  return new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json' } });
}

async function proxy(request, env, url) {
  const backend = (env.BACKEND_URL || '').replace(/\/+$/, '');
  if (!backend || backend.includes('YOUR-')) return json(503, 'Backend URL is not configured (set BACKEND_URL on the Worker)');
  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''));
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer();
  let resp;
  try {
    resp = await fetch(backend + url.pathname + url.search, init);
  } catch (e) {
    return json(502, 'Backend is unreachable - it may be waking up, retry in a minute');
  }
  if (resp.headers.get('x-render-routing') === 'no-server') {
    return json(503, 'Backend server not found at ' + backend + ' - deploy it on Render or fix BACKEND_URL');
  }
  const out = new Response(resp.body, resp);
  out.headers.set('Cache-Control', 'no-store');
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (PROXY.test(url.pathname)) return proxy(request, env, url);
    if (url.pathname.startsWith('/static/')) {  // index.html references /static/app.js (Flask layout)
      url.pathname = url.pathname.slice(7);
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
