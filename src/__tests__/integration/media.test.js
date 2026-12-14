import { POST as UPLOAD } from '@/app/api/media/route';
import { GET as SERVE } from '@/app/media/[name]/route';
import { POST as CREATE } from '@/app/api/posts/route';
import { PUT } from '@/app/api/posts/[id]/route';
import { normalizeCover, sniff } from '@/lib/media';
import { clearAll } from '../helpers/db';
import { req } from '../helpers/request';

jest.mock('@/lib/telegram', () => ({ publishToTelegram: jest.fn().mockResolvedValue(undefined) }));
beforeEach(() => clearAll());

// A 1x1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function upload(buf, name, { admin = true } = {}) {
  const form = new FormData();
  form.append('file', new Blob([buf]), name);
  return UPLOAD(new Request('http://localhost/api/media', {
    method: 'POST', body: form,
    headers: admin ? { Authorization: `Bearer ${process.env.ADMIN_TOKEN}` } : {},
  }));
}

describe('cover photo upload', () => {
  test('needs the owner token', async () => {
    expect((await upload(PNG, 'a.png', { admin: false })).status).toBe(401);
  });

  test('stores a photo and serves it back', async () => {
    const res = await upload(PNG, 'Мой кофе.png');
    expect(res.status).toBe(201);
    const { url, name } = await res.json();
    expect(url).toMatch(/^\/media\/[a-z0-9-]+\.png$/);
    const got = await SERVE(req(url), { params: { name } });
    expect(got.status).toBe(200);
    expect(got.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await got.arrayBuffer()).equals(PNG)).toBe(true);
  });

  test('goes by the file itself, not its name', async () => {
    expect((await upload(Buffer.from('<script>alert(1)</script>'), 'photo.jpg')).status).toBe(415);
    expect(sniff(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  });

  test('refuses a photo over 5 MB', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 + 10)]);
    expect((await upload(big, 'big.png')).status).toBe(413);
  });

  test('does not serve anything outside the uploads folder', async () => {
    for (const name of ['../restdb.sqlite', '..%2F..%2Fpackage.json', 'a.svg', '.env.local']) {
      expect((await SERVE(req('/media/x'), { params: { name } })).status).toBe(404);
    }
  });
});

describe('post cover_image', () => {
  const create = (body) => CREATE(req('/api/posts', { method: 'POST', body: { title: 'T', ...body } }));

  test('accepts an uploaded photo, a repo image or an https address', async () => {
    expect(normalizeCover('/media/kofe-a1b2c3.jpg')).toBe('/media/kofe-a1b2c3.jpg');
    expect(normalizeCover('/images/blog/loyalty-card.jpg')).toBe('/images/blog/loyalty-card.jpg');
    expect(normalizeCover('https://example.com/a.jpg')).toBe('https://example.com/a.jpg');
    expect(normalizeCover('')).toBeNull();
    const post = await (await create({ cover_image: '/images/blog/loyalty-card.jpg' })).json();
    expect(post.cover_image).toBe('/images/blog/loyalty-card.jpg');
  });

  test('refuses anything else', async () => {
    for (const bad of ['javascript:alert(1)', 'http://example.com/a.jpg', '/api/demos', '/images/../../etc/passwd.jpg', '/media/../x.jpg']) {
      expect((await create({ cover_image: bad })).status).toBe(400);
    }
  });

  test('an edit keeps the cover unless it is changed or cleared', async () => {
    const post = await (await create({ cover_image: '/images/blog/loyalty-card.jpg' })).json();
    const put = (body) => PUT(req(`/api/posts/${post.id}`, { method: 'PUT', body }), { params: { id: String(post.id) } });
    expect((await (await put({ title: 'New' })).json()).cover_image).toBe('/images/blog/loyalty-card.jpg');
    expect((await (await put({ cover_image: '' })).json()).cover_image).toBeNull();
  });
});
