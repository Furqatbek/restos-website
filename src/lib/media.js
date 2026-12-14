import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import { slugify } from './slugify';

// Cover photos for blog posts.
//
// A post's `cover_image` is one of:
//   /media/<file>    a photo the owner uploaded (POST /api/media); it lives in
//                    the data volume next to the database, so it survives
//                    rebuilds, and is served by app/media/[name]/route.js
//   /images/<path>   a file committed to the repo under public/images
//   https://...      a picture hosted elsewhere
// Anything else is refused. /media is deliberately not under /api: robots.txt
// keeps crawlers out of /api, and search engines should be able to fetch covers.

const BASE = 'https://restos.uz';
export const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,80}\.(jpg|png|webp)$/;
const REPO_RE = /^\/images\/[a-z0-9][a-z0-9/_-]*\.(jpg|jpeg|png|webp)$/i;

export function uploadsDir() {
  const dir = process.env.UPLOADS_DIR || path.join(process.cwd(), 'data', 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// The file's real type, from its first bytes; the name and the browser's
// claimed type are not trusted.
export function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

export function saveUpload(buf, originalName = '') {
  if (!buf?.length) throw fail('no file received');
  if (buf.length > MAX_BYTES) throw fail(`the photo is larger than ${MAX_BYTES / 1024 / 1024} MB`, 413);
  const ext = sniff(buf);
  if (!ext) throw fail('only JPG, PNG or WebP photos are accepted', 415);
  const stem = slugify(String(originalName).replace(/\.[a-z0-9]+$/i, '')).slice(0, 50) || 'photo';
  const name = `${stem}-${randomBytes(3).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir(), name), buf);
  return { name, url: `/media/${name}`, bytes: buf.length, type: TYPES[ext] };
}

export function readMedia(name) {
  if (!NAME_RE.test(String(name))) return null;
  const file = path.join(uploadsDir(), name);
  if (!fs.existsSync(file)) return null;
  return { buf: fs.readFileSync(file), type: TYPES[name.split('.').pop()] };
}

// Validates what a post may store. '' or null clears the cover.
export function normalizeCover(value) {
  if (value == null) return null;
  const v = String(value).trim();
  if (!v) return null;
  if (v.startsWith('/media/') && NAME_RE.test(v.slice(7))) return v;
  if (REPO_RE.test(v) && !v.includes('..')) return v;
  try {
    const u = new URL(v);
    if (u.protocol === 'https:') return u.toString();
  } catch (_) { /* not a URL */ }
  throw fail('cover_image must be /media/<uploaded file>, /images/<file> or an https:// address');
}

export function coverUrl(cover) {
  if (!cover) return null;
  return cover.startsWith('/') ? `${BASE}${cover}` : cover;
}

// The photo's bytes when it is one of ours, for sending to Telegram directly.
export function coverBytes(cover) {
  if (!cover) return null;
  if (cover.startsWith('/media/')) return readMedia(cover.slice(7));
  if (cover.startsWith('/images/')) {
    const file = path.join(process.cwd(), 'public', cover);
    if (!file.startsWith(path.join(process.cwd(), 'public')) || !fs.existsSync(file)) return null;
    const ext = cover.split('.').pop().toLowerCase().replace('jpeg', 'jpg');
    return { buf: fs.readFileSync(file), type: TYPES[ext] };
  }
  return null;
}
