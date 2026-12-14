export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { isAdmin, unauthorized } from '@/lib/admin';
import { saveUpload, MAX_BYTES } from '@/lib/media';

// Upload a photo (owner only). Returns the address to put in a post's
// `cover_image`.
//   curl -X POST https://restos.uz/api/media \
//     -H "Authorization: Bearer $ADMIN_TOKEN" -F "file=@photo.jpg"
export async function POST(req) {
  if (!isAdmin(req)) return unauthorized();
  const declared = Number(req.headers.get('content-length') || 0);
  if (declared > MAX_BYTES + 100_000) {
    return NextResponse.json({ error: `the photo is larger than ${MAX_BYTES / 1024 / 1024} MB` }, { status: 413 });
  }
  let file;
  try {
    file = (await req.formData()).get('file');
  } catch (_) {
    return NextResponse.json({ error: 'send the photo as form field "file"' }, { status: 400 });
  }
  if (!file || typeof file === 'string') {
    return NextResponse.json({ error: 'send the photo as form field "file"' }, { status: 400 });
  }
  try {
    const saved = saveUpload(Buffer.from(await file.arrayBuffer()), file.name);
    return NextResponse.json({ ok: true, ...saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: err.status || 500 });
  }
}
