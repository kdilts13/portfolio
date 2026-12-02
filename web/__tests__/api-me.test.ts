import { fetchMe } from '../src/lib/api';
import type { User } from 'firebase/auth';
import { getIdToken } from 'firebase/auth';

jest.mock('firebase/auth', () => ({ getIdToken: jest.fn() }));

const user = { uid: 'user-1' } as User;
const token = getIdToken as jest.Mock;

beforeEach(() => {
  token.mockResolvedValue('test-token');
  global.fetch = jest.fn();
});

it('normalizes permissions and requests fresh account data', async () => {
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: async () => ({
      uid: 'user-1',
      email: 'user@example.com',
      approved: false,
      permissions: ['coffee-shop.preview', 2, 'future.feature', 'coffee-shop.preview'],
    }),
  });
  expect(await fetchMe(user)).toEqual({
    uid: 'user-1',
    email: 'user@example.com',
    approved: false,
    permissions: ['coffee-shop.preview', 'future.feature'],
  });
  expect(global.fetch).toHaveBeenCalledWith(
    '/app-api/me',
    expect.objectContaining({ cache: 'no-store' }),
  );
});

it.each([undefined, null, 'invalid', []])('uses empty permissions for %p', async (permissions) => {
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: async () => ({
      uid: 'user-1',
      email: 'user@example.com',
      approved: true,
      permissions,
    }),
  });
  expect((await fetchMe(user))?.permissions).toEqual([]);
});

it('rejects invalid account data and failed requests', async () => {
  (global.fetch as jest.Mock)
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        uid: 'other-user',
        email: 'user@example.com',
        approved: true,
      }),
    })
    .mockResolvedValueOnce({ ok: false });
  expect(await fetchMe(user)).toBeNull();
  expect(await fetchMe(user)).toBeNull();
});
