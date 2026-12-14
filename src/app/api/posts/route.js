export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { isAdmin, unauthorized } from '@/lib/admin';
import db from '@/lib/db';
import { publishToTelegram } from '@/lib/telegram';
import { slugify, uniqueSlug } from '@/lib/slugify';
import { normalizeCover } from '@/lib/media';

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const lang = searchParams.get('lang');
  // Drafts and archived posts are the owner's; the public sees published only.
  const status = isAdmin(req) ? searchParams.get('status') : 'published';
  const featured = searchParams.get('featured');
  const limit = Math.min(parseInt(searchParams.get('limit') || '100'), 500);

  let query = 'SELECT * FROM posts WHERE 1=1';
  const params = [];

  if (lang) { query += ' AND lang = ?'; params.push(lang); }
  if (status) { query += ' AND status = ?'; params.push(status); }
  if (featured !== null && featured !== undefined) { query += ' AND featured = ?'; params.push(featured === 'true' ? 1 : 0); }
  query += ' ORDER BY COALESCE(published_at, created_at) DESC LIMIT ?';
  params.push(limit);

  const rows = db.prepare(query).all(...params);
  return NextResponse.json(rows);
}

export async function POST(req) {
  if (!isAdmin(req)) return unauthorized();
  const {
    title, slug, excerpt, body, category, glyph = 'R', color = 'b1',
    read_time = 5, lang = 'en', featured = false,
    status = 'draft', published_at,
    meta_title, meta_description, keywords, cover_image,
  } = await req.json();

  if (!title?.trim()) {
    return NextResponse.json({ error: 'title is required' }, { status: 400 });
  }
  if (!['draft', 'published'].includes(status)) {
    return NextResponse.json({ error: 'status must be draft or published' }, { status: 400 });
  }

  let cover;
  try { cover = normalizeCover(cover_image); } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  const pubAt = status === 'published'
    ? (published_at || new Date().toISOString())
    : null;

  // Keyword-rich URL slug — provided or transliterated from the title, unique.
  const slugExists = db.prepare('SELECT 1 FROM posts WHERE slug = ?');
  const finalSlug = uniqueSlug(
    slugify(slug?.trim() || title),
    (s) => !!slugExists.get(s),
  );

  const result = db.prepare(
    `INSERT INTO posts (title, slug, excerpt, body, category, glyph, color, read_time, lang, featured, status, meta_title, meta_description, keywords, cover_image, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    title.trim(), finalSlug, excerpt?.trim() || null, body?.trim() || null, category?.trim() || null,
    glyph, color, read_time, lang, featured ? 1 : 0, status,
    meta_title?.trim() || null, meta_description?.trim() || null, keywords?.trim() || null, cover, pubAt
  );

  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(result.lastInsertRowid);

  if (row.status === 'published') {
    publishToTelegram(row); // fire-and-forget; don't block response
  }

  return NextResponse.json(row, { status: 201 });
}
