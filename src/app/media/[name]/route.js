export const dynamic = 'force-dynamic';
import { readMedia } from '@/lib/media';

// Serves photos uploaded through /api/media. File names carry a random
// suffix and never change, so they can be cached for a long time.
export function GET(req, { params }) {
  const media = readMedia(params.name);
  if (!media) return new Response('Not found', { status: 404 });
  return new Response(media.buf, {
    headers: {
      'Content-Type': media.type,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
