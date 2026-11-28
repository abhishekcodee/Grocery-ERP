// Cloudflare Pages Function: forwards /api, /invoice and /print to the Flask backend.
// Same-origin proxying keeps the session cookie first-party, so no CORS setup is needed.
export async function proxy({ request, env }) {
  const backend = (env.BACKEND_URL || '').replace(/\/+$/, '');
  if (!backend) {
    return new Response(JSON.stringify({ error: 'BACKEND_URL is not configured on Cloudflare Pages' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
  const url = new URL(request.url);
  const target = backend + url.pathname + url.search;
  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''));
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer();
  let resp;
  try {
    resp = await fetch(target, init);
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Backend is unreachable, please retry in a minute' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
  const out = new Response(resp.body, resp);
  out.headers.set('Cache-Control', 'no-store');
  return out;
}
