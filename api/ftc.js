// Same-origin proxy for the FTC Events API (https://ftc-api.firstinspires.org/v2.0).
//
// Why: the FTC API does not send CORS headers and rejects the browser's OPTIONS
// preflight, so a page on another origin cannot call it directly. This function
// forwards one GET request per call. The scout's username and token travel in
// the Authorization header of each request and are never stored or logged here.

const ALLOWED_PATH = /^\/\d{4}\/(events|teams|matches\/[A-Za-z0-9_-]{1,24})$/;
const UPSTREAM = 'https://ftc-api.firstinspires.org/v2.0';

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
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

  const auth = String(req.headers?.authorization || req.headers?.Authorization || '');
  if (!/^Basic\s+[A-Za-z0-9+/=]+$/i.test(auth)) {
    send(res, 401, { error: 'Missing FTC API credentials' });
    return;
  }

  const query = eventCode ? `?eventCode=${encodeURIComponent(eventCode.toUpperCase())}` : '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const upstream = await fetch(`${UPSTREAM}${path}${query}`, {
      headers: { Authorization: auth, Accept: 'application/json' },
      signal: controller.signal,
    });
    const text = await upstream.text();
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(text);
  } catch {
    send(res, 502, { error: 'Could not reach the FTC API' });
  } finally {
    clearTimeout(timer);
  }
}
