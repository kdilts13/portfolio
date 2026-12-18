/** @jest-environment node */
import { GET, POST } from '../src/app/app-api/public/coffee/shops/[shopId]/menu/route';
import { GET as authenticatedGet } from '../src/app/app-api/[...path]/route';

jest.mock('server-only', () => ({}));

const context = (shopId: string) => ({ params: Promise.resolve({ shopId }) });
const request = () => new Request('http://localhost:3000/app-api/public/coffee/shops/demo/menu', {
  headers: { authorization: 'Bearer browser-token', cookie: 'session=private' },
});

beforeEach(() => {
  process.env.API_BASE = 'http://localhost:8080';
  global.fetch = jest.fn();
});

afterEach(() => {
  delete process.env.API_BASE;
  jest.restoreAllMocks();
});

it('forwards only a public GET locally without browser credentials or caching', async () => {
  (global.fetch as jest.Mock).mockResolvedValue(new Response('{"shopId":"demo"}', {
    status: 200, headers: { 'content-type': 'application/json' },
  }));
  const response = await GET(request(), context('demo'));
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe('http://localhost:8080/api/coffee/shops/demo/menu');
  const init = (global.fetch as jest.Mock).mock.calls[0][1];
  expect(init).toMatchObject({ method: 'GET', cache: 'no-store', redirect: 'manual' });
  expect(init.headers).toEqual({});
});

it('uses a Cloud Run identity token without forwarding client credentials', async () => {
  process.env.API_BASE = 'https://api.example.run.app';
  (global.fetch as jest.Mock)
    .mockResolvedValueOnce(new Response('service-token'))
    .mockResolvedValueOnce(new Response('missing', { status: 404 }));
  const response = await GET(request(), context('demo'));
  expect(response.status).toBe(404);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const [metadataUrl, metadataInit] = (global.fetch as jest.Mock).mock.calls[0];
  expect(metadataUrl).toContain('metadata.google.internal');
  expect(metadataInit.headers).toEqual({ 'Metadata-Flavor': 'Google' });
  const [apiUrl, apiInit] = (global.fetch as jest.Mock).mock.calls[1];
  expect(apiUrl).toBe('https://api.example.run.app/api/coffee/shops/demo/menu');
  expect(apiInit.headers).toEqual({ authorization: 'Bearer service-token' });
});

it('rejects bad IDs and unsupported methods without network access', async () => {
  expect((await GET(request(), context('Bad_ID'))).status).toBe(400);
  expect((await POST()).status).toBe(405);
  expect(global.fetch).not.toHaveBeenCalled();
});

it('returns generic connection errors and never follows redirects', async () => {
  (global.fetch as jest.Mock).mockRejectedValue(new Error('internal host and token'));
  const response = await GET(request(), context('demo'));
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain('internal host');
  expect(response.headers.get('cache-control')).toBe('no-store');
});

it('keeps the catch-all proxy authenticated', async () => {
  const response = await authenticatedGet(new Request('http://localhost:3000/app-api/me') as never);
  expect(response.status).toBe(401);
  expect(global.fetch).not.toHaveBeenCalled();
});
