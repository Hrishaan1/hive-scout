// Same-origin proxy for the FTC Events API (https://ftc-api.firstinspires.org/v2.0).
//
// Why: the FTC API does not send CORS headers and rejects the browser's OPTIONS
// preflight, so a page on another origin cannot call it directly. This function
// forwards one GET request per call, using the site's shared FTC Events API
// username and token from server environment variables (FTC_API_USERNAME and
// FTC_API_TOKEN in Vercel). Nothing is stored or logged here.
//
// A short in-memory cache (10 minutes) keeps repeat requests for the same
// season and event from hitting the shared FTC API key again.

const UPSTREAM = String(process.env.FTC_API_BASE || 'https://ftc-api.firstinspires.org/v2.0').replace(/\/+$/, '');
const ALLOWED_PATH = /^\/\d{4}\/(events|teams|matches\/[A-Za-z0-9_-]{1,24})$/;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 150;

/** @type {Map<string, { status: number, body: string, type: string, expires: number }>} */
const cache = new Map();

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function pruneCache() {
  const now = Date.now();
  for (const [key, item] of cache) {
    if (item.expires <= now) cache.delete(key);
  }
  while (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, { error: 'Method not allowed' });
    return;
  }

  let url;
  try {
    url = new URL(req.url || '/', 'http://local');
  } catch {
    send(res, 400, { error: 'Bad request' });
    return;
  }

  const path = url.searchParams.get('path') || '';
  const eventCode = url.searchParams.get('eventCode') || '';
  if (!ALLOWED_PATH.test(path)) {
    send(res, 400, { error: 'Unsupported FTC API path' });
    return;
  }
  if (eventCode && !/^[A-Za-z0-9_-]{2,24}$/.test(eventCode)) {
    send(res, 400, { error: 'Bad event code' });
    return;
  }

  const username = String(process.env.FTC_API_USERNAME || '').trim();
  const token = String(process.env.FTC_API_TOKEN || '').trim();
  if (!username || !token) {
    send(res, 503, {
      error: 'Event sync is not set up on the server yet. The site owner must add FTC_API_USERNAME and FTC_API_TOKEN in Vercel.',
    });
    return;
  }

  const query = eventCode ? `?eventCode=${encodeURIComponent(eventCode.toUpperCase())}` : '';
  const cacheKey = `${path}${query}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > now) {
    res.statusCode = hit.status;
    res.setHeader('Content-Type', hit.type);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-FirstPick-Cache', 'hit');
    res.end(req.method === 'HEAD' ? undefined : hit.body);
    return;
  }

  const auth = `Basic ${Buffer.from(`${username}:${token}`, 'utf8').toString('base64')}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const upstream = await fetch(`${UPSTREAM}${path}${query}`, {
      headers: { Authorization: auth, Accept: 'application/json' },
      signal: controller.signal,
    });
    const text = await upstream.text();
    const type = upstream.headers.get('content-type') || 'application/json; charset=utf-8';
    if (upstream.ok) {
      pruneCache();
      cache.delete(cacheKey);
      cache.set(cacheKey, { status: upstream.status, body: text, type, expires: Date.now() + CACHE_TTL_MS });
    }
    res.statusCode = upstream.status === 401 || upstream.status === 403 ? upstream.status : upstream.status;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-FirstPick-Cache', 'miss');
    res.end(req.method === 'HEAD' ? undefined : text);
  } catch {
    send(res, 502, { error: 'Could not reach the FTC API' });
  } finally {
    clearTimeout(timer);
  }
}
