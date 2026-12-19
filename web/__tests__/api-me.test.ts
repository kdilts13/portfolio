import { apiFetch, fetchMe } from '../src/lib/api';
import { auth } from '@/lib/firebase';
import type { User } from 'firebase/auth';
import { getIdToken } from 'firebase/auth';

jest.mock('firebase/auth', () => ({ getIdToken: jest.fn() }));
jest.mock('@/lib/firebase', () => ({ auth: { currentUser: null } }));

const user = { uid: 'user-1' } as User;
const token = getIdToken as jest.Mock;
const mockAuth = auth as { currentUser: User | null };

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.currentUser = user;
  token.mockResolvedValue('test-token');
  global.fetch = jest.fn();
});

it('rejects stale user references after sign-out or account switching', async () => {
  mockAuth.currentUser = null;
  await expect(apiFetch('/protected', user)).rejects.toThrow('Authentication session changed');
  mockAuth.currentUser = { uid: user.uid } as User;
  await expect(apiFetch('/protected', user)).rejects.toThrow('Authentication session changed');
  expect(token).not.toHaveBeenCalled();
  expect(global.fetch).not.toHaveBeenCalled();
});

it('does not dispatch a request if sign-out occurs during token retrieval', async () => {
  let resolveToken!: (value: string) => void;
  token.mockReturnValueOnce(new Promise<string>((resolve) => { resolveToken = resolve; }));
  const request = apiFetch('/protected', user);
  mockAuth.currentUser = null;
  resolveToken('old-token');
  await expect(request).rejects.toThrow('Authentication session changed');
  expect(global.fetch).not.toHaveBeenCalled();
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
