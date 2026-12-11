import { GET as FUNNEL } from '@/app/api/funnel/route';
import { GET as BOARD, PATCH } from '@/app/api/leads/route';
import { POST as EVENT } from '@/app/api/events/route';
import { POST as DEMO } from '@/app/api/demos/route';
import db from '@/lib/db';
import { clearAll } from '../helpers/db';
import { req } from '../helpers/request';

jest.mock('@/lib/telegram', () => ({ notifyLead: jest.fn().mockResolvedValue(), notifyFoodCost: jest.fn().mockResolvedValue() }));

beforeEach(() => clearAll());
const KEY = process.env.ADMIN_TOKEN;

async function signIn(path = '/api/funnel?days=7') {
  const res = await FUNNEL(req(`${path}&key=${KEY}`, { admin: false }));
  return { res, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
}

// A saved copy of the funnel page once carried the owner key in its address
// and links. The key is now swapped for a cookie on arrival.
describe('owner sign-in by ?key=', () => {
  test('redirects to the same page without the key and sets an HttpOnly cookie', async () => {
    const { res } = await signIn();
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/api/funnel?days=7');
    const set = res.headers.get('set-cookie');
    expect(set).toMatch(/HttpOnly/);
    expect(set).toMatch(/SameSite=Lax/);
    expect(set).not.toContain(KEY);
  });

  test('the cookie opens the pages, and the page no longer contains the key', async () => {
    const { cookie } = await signIn();
    const res = await FUNNEL(req('/api/funnel?days=7', { admin: false, headers: { Cookie: cookie } }));
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain(KEY);
    expect((await BOARD(req('/api/leads', { admin: false, headers: { Cookie: cookie } }))).status).toBe(200);
  });

  test('a wrong key or a made-up cookie gets nothing', async () => {
    expect((await FUNNEL(req('/api/funnel?key=wrong-key-0123456789', { admin: false }))).status).toBe(401);
    expect((await FUNNEL(req('/api/funnel', { admin: false, headers: { Cookie: 'restos_admin=abc' } }))).status).toBe(401);
  });

  test('the cookie changes data only from our own pages', async () => {
    const { cookie } = await signIn();
    await DEMO(req('/api/demos', { method: 'POST', body: { name: 'A', phone: '+998901112233', company: 'C' } }));
    const id = db.prepare('SELECT id FROM demo_requests').get().id;
    const patch = (headers) => PATCH(req('/api/leads', { method: 'PATCH', admin: false, body: { table: 'demo', id, status: 'won' }, headers: { Cookie: cookie, Host: 'localhost', ...headers } }));
    expect((await patch({ Origin: 'https://evil.example' })).status).toBe(401);
    expect((await patch({})).status).toBe(401);
    expect((await patch({ Origin: 'http://localhost' })).status).toBe(200);
  });

  test("the owner's own browser is left out of the statistics", async () => {
    const { cookie } = await signIn();
    const res = await EVENT(req('/api/events', { method: 'POST', admin: false, body: { event_type: 'page_view', session_id: 'me' }, headers: { Cookie: cookie } }));
    expect((await res.json()).skipped).toBe('owner');
    expect(db.prepare('SELECT COUNT(*) n FROM events').get().n).toBe(0);
  });
});
