import { timingSafeEqual, createHmac } from 'crypto';
import { NextResponse } from 'next/server';

// Owner-only API access. Reading leads (names, phone numbers) and writing
// posts or vacancies require the ADMIN_TOKEN from .env.local. Fail closed:
// with no ADMIN_TOKEN configured nothing is admin.
//
// Three ways in:
//   - `Authorization: Bearer <token>` — curl and scripts;
//   - `?key=<token>` — once, in a browser. The report pages answer it by
//     setting a cookie and redirecting to the same address WITHOUT the key
//     (adminKeyRedirect below), so the key does not stay in the address bar,
//     in page links, in screenshots or in a saved copy of the page. It did:
//     a saved funnel report carried the key in four places;
//   - the `restos_admin` cookie that redirect sets. It holds a value derived
//     from the token, not the token, and changing ADMIN_TOKEN invalidates it.
export const ADMIN_COOKIE = 'restos_admin';
const COOKIE_DAYS = 30;

function token() {
  const t = process.env.ADMIN_TOKEN || '';
  return t.length >= 16 ? t : '';
}

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

function cookieValue() {
  return createHmac('sha256', token()).update('restos-admin-cookie-v1').digest('hex');
}

function readCookie(req, name) {
  const raw = req.headers?.get?.('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

function keyFromQuery(req) {
  try { return new URL(req.url).searchParams.get('key') || ''; } catch (_) { return ''; }
}

// True when this browser holds the owner cookie. Also used to keep the
// owner's own visits out of the statistics.
export function hasAdminCookie(req) {
  if (!token() || !req) return false;
  const c = readCookie(req, ADMIN_COOKIE);
  return !!c && same(c, cookieValue());
}

export function isAdmin(req) {
  if (!token() || !req) return false;

  const auth = req.headers?.get?.('authorization') || '';
  if (auth.startsWith('Bearer ') && same(auth.slice(7).trim(), token())) return true;

  const key = keyFromQuery(req);
  if (key && same(key, token())) return true;

  if (!hasAdminCookie(req)) return false;
  // A cookie travels with any request the browser makes to us, so for
  // anything that changes data make sure the page that sent it is ours.
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') return true;
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch (_) { return false; }
}

// For the owner's HTML pages: if the request carried a valid ?key=, answer
// with the cookie and a redirect to the same address without it. Returns null
// when there is nothing to do.
export function adminKeyRedirect(req) {
  const key = keyFromQuery(req);
  if (!key || !token() || !same(key, token())) return null;
  const url = new URL(req.url);
  url.searchParams.delete('key');
  const qs = url.searchParams.toString();
  const secure = (req.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')) === 'https';
  return new NextResponse(null, {
    status: 303,
    headers: {
      // Relative, so it is right whatever host and scheme the proxy passed on.
      Location: `${url.pathname}${qs ? `?${qs}` : ''}`,
      'Set-Cookie': `${ADMIN_COOKIE}=${cookieValue()}; Path=/api; Max-Age=${COOKIE_DAYS * 86400}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

export function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}
