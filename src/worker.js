// Cloudflare Worker: serves the frontend from static/ and proxies the API to the Flask backend.
// Same-origin proxying keeps the login cookie first-party, so no CORS setup is needed.
// A cron trigger pings the backend so a free Render instance does not go to sleep.
const PROXY = /^\/(api|invoice|print)(\/|$)/;
const WAKE_WAIT_MS = 45000;  // how long to keep retrying while Render brings a sleeping instance up

function json(status, error) {
  return new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
const backendOf = env => (env.BACKEND_URL || '').replace(/\/+$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Render answers from its edge (x-render-routing set) when the app itself never saw the request:
// the instance is asleep / starting (no-deploy, 502/503) or the service does not exist (no-server).
const renderEdge = resp => resp.headers.get('x-render-routing');

async function proxy(request, env, url) {
  const backend = backendOf(env);
  if (!backend || backend.includes('YOUR-')) return json(503, 'Backend URL is not configured (set BACKEND_URL on the Worker)');
  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''));
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  const deadline = Date.now() + WAKE_WAIT_MS;
  let resp, wait = 1500;
  for (;;) {
    try {
      resp = await fetch(backend + url.pathname + url.search, { method: request.method, headers, body, redirect: 'manual' });
    } catch (e) {
      resp = null;
    }
    const edge = resp && renderEdge(resp);
    if (edge === 'no-server') return json(503, 'Backend server not found at ' + backend + ' - deploy it on Render or fix BACKEND_URL');
    // safe to retry any method: the request never reached the app
    const retry = !resp || (edge && resp.status >= 500);
    if (!retry) break;
    if (Date.now() + wait > deadline) {
      return json(503, 'Server is starting up (free plan wakes up after being idle). Please try again in a minute.');
    }
    await sleep(wait);
    wait = Math.min(wait * 1.5, 6000);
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
  // keep-alive: Render's free plan sleeps after 15 idle minutes
  async scheduled(event, env, ctx) {
    const backend = backendOf(env);
    if (backend) ctx.waitUntil(fetch(backend + '/api/health').catch(() => {}));
  },
};
