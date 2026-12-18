import { fetchPublicMenu, PublicMenuError } from '../src/lib/coffee/public-menu';

const originalFetch = global.fetch;
const menu = { shopId: 'another-shop', name: 'Another Shop', categories: [], flavors: [] };

beforeEach(() => { global.fetch = jest.fn(); });
afterEach(() => { global.fetch = originalFetch; });

it('uses the shop-specific same-origin public route without credentials', async () => {
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200, json: async () => menu });
  expect(await fetchPublicMenu('another-shop')).toEqual(menu);
  expect(global.fetch).toHaveBeenCalledWith('/app-api/public/coffee/shops/another-shop/menu',
    expect.objectContaining({ method: 'GET', credentials: 'omit', cache: 'no-store' }));
  const options = (global.fetch as jest.Mock).mock.calls[0][1];
  expect(options).not.toHaveProperty('headers');
});

it.each(['Bad_ID', '-bad', 'bad-', 'a'.repeat(65), 'a/b'])('rejects invalid shop ID %s without a request', async (id) => {
  await expect(fetchPublicMenu(id)).rejects.toMatchObject({ kind: 'invalid' });
  expect(global.fetch).not.toHaveBeenCalled();
});

it('distinguishes missing shops from failures and rejects malformed bodies', async () => {
  (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 404 });
  await expect(fetchPublicMenu('demo')).rejects.toMatchObject({ kind: 'missing' });
  (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 500 });
  await expect(fetchPublicMenu('demo')).rejects.toMatchObject({ kind: 'unavailable' });
  (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network'));
  await expect(fetchPublicMenu('demo')).rejects.toBeInstanceOf(PublicMenuError);
  (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ...menu, shopId: 'demo', flavors: [{ status: 'hidden' }] }) });
  await expect(fetchPublicMenu('demo')).rejects.toMatchObject({ kind: 'unavailable' });
});
