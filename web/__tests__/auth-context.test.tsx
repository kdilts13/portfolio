import { act, fireEvent, render, screen } from '@testing-library/react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { fetchMe } from '../src/lib/api';
import { AuthProvider, useAuth } from '../src/context/auth-context';
import { auth } from '@/lib/firebase';

jest.mock('@/lib/firebase', () => ({ auth: { currentUser: null } }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn() }));
jest.mock('@/lib/api', () => ({ fetchMe: jest.fn() }));

type Account = Awaited<ReturnType<typeof fetchMe>>;
const fetchAccount = fetchMe as jest.MockedFunction<typeof fetchMe>;
let authChanged: (user: User | null) => void;
const unsubscribe = jest.fn();
const userA = { uid: 'a' } as User;
const userB = { uid: 'b' } as User;
const mockAuth = auth as { currentUser: User | null };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function account(uid: string, approved: boolean, permissions: string[]): NonNullable<Account> {
  return { uid, email: `${uid}@example.com`, approved, permissions };
}

function Probe() {
  const { user, me, loading, accountStatus, hasPermission, refreshMe } = useAuth();
  return (
    <>
      <div data-testid="state">
        {JSON.stringify({
          uid: user?.uid ?? null,
          me,
          loading,
          accountStatus,
          hasPreview: hasPermission('coffee-shop.preview'),
          hasDifferentCase: hasPermission('Coffee-Shop.Preview'),
          hasFuture: hasPermission('future.feature'),
        })}
      </div>
      <button onClick={() => void refreshMe()}>Refresh</button>
    </>
  );
}

function state() {
  return JSON.parse(screen.getByTestId('state').textContent || '{}');
}

beforeEach(() => {
  jest.clearAllMocks();
  (onAuthStateChanged as jest.Mock).mockImplementation((_auth, callback) => {
    authChanged = (user) => {
      mockAuth.currentUser = user;
      callback(user);
    };
    return unsubscribe;
  });
});

it('distinguishes initialization, sign-out, loading, ready, and error', async () => {
  const pending = deferred<Account>();
  fetchAccount.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(null);
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  expect(state()).toMatchObject({
    uid: null,
    loading: true,
    accountStatus: 'idle',
    hasPreview: false,
  });
  await act(async () => {
    authChanged(null);
  });
  expect(state()).toMatchObject({
    uid: null,
    loading: false,
    accountStatus: 'idle',
    hasPreview: false,
  });
  await act(async () => {
    authChanged(userA);
  });
  expect(state()).toMatchObject({
    uid: 'a',
    me: null,
    loading: true,
    accountStatus: 'loading',
    hasPreview: false,
  });
  await act(async () => {
    pending.resolve(account('a', false, ['coffee-shop.preview', 'future.feature']));
  });
  expect(state()).toMatchObject({
    uid: 'a',
    loading: false,
    accountStatus: 'ready',
    hasPreview: true,
    hasDifferentCase: false,
    hasFuture: true,
  });
  await act(async () => {
    authChanged(userB);
  });
  expect(state()).toMatchObject({ uid: 'b', me: null, hasPreview: false });
  await act(async () => {});
  expect(state()).toMatchObject({
    uid: 'b',
    me: null,
    loading: false,
    accountStatus: 'error',
    hasPreview: false,
  });
});

it('does not infer permissions from approval and refresh can grant or remove access', async () => {
  fetchAccount
    .mockResolvedValueOnce(account('a', true, []))
    .mockResolvedValueOnce(account('a', false, ['coffee-shop.preview']))
    .mockResolvedValueOnce(account('a', false, []));
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await act(async () => {
    authChanged(userA);
  });
  expect(state()).toMatchObject({
    accountStatus: 'ready',
    hasPreview: false,
    me: { approved: true },
  });
  await act(async () => {
    fireEvent.click(screen.getByText('Refresh'));
  });
  expect(state()).toMatchObject({
    accountStatus: 'ready',
    hasPreview: true,
    me: { approved: false },
  });
  await act(async () => {
    fireEvent.click(screen.getByText('Refresh'));
  });
  expect(state()).toMatchObject({ accountStatus: 'ready', hasPreview: false });
});

it('clears permissions immediately during refresh and after failure', async () => {
  const pending = deferred<Account>();
  fetchAccount
    .mockResolvedValueOnce(account('a', false, ['coffee-shop.preview']))
    .mockReturnValueOnce(pending.promise);
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await act(async () => {
    authChanged(userA);
  });
  fireEvent.click(screen.getByText('Refresh'));
  expect(state()).toMatchObject({ accountStatus: 'loading', me: null, hasPreview: false });
  await act(async () => {
    pending.resolve(null);
  });
  expect(state()).toMatchObject({ accountStatus: 'error', me: null, hasPreview: false });
  await act(async () => {
    authChanged(null);
  });
  expect(state()).toMatchObject({ uid: null, me: null, hasPreview: false });
  fireEvent.click(screen.getByText('Refresh'));
  expect(fetchAccount).toHaveBeenCalledTimes(2);
});

it('ignores delayed responses after sign-out and user switches', async () => {
  const old = deferred<Account>();
  fetchAccount.mockReturnValueOnce(old.promise).mockResolvedValueOnce(account('b', false, []));
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await act(async () => {
    authChanged(userA);
  });
  await act(async () => {
    authChanged(null);
    authChanged(userB);
  });
  await act(async () => {
    old.resolve(account('a', false, ['coffee-shop.preview']));
  });
  expect(state()).toMatchObject({ uid: 'b', accountStatus: 'ready', hasPreview: false });
});

it('ignores a delayed response after sign-out', async () => {
  const pending = deferred<Account>();
  fetchAccount.mockReturnValue(pending.promise);
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await act(async () => {
    authChanged(userA);
  });
  await act(async () => {
    authChanged(null);
  });
  await act(async () => {
    pending.resolve(account('a', false, ['coffee-shop.preview']));
  });
  expect(state()).toMatchObject({ uid: null, me: null, accountStatus: 'idle', hasPreview: false });
});

it('ignores account data when the SDK has signed out before the observer runs', async () => {
  const pending = deferred<Account>();
  fetchAccount.mockReturnValueOnce(pending.promise);
  render(<AuthProvider><Probe /></AuthProvider>);
  await act(async () => { authChanged(userA); });
  mockAuth.currentUser = null;
  await act(async () => {
    pending.resolve(account('a', false, ['coffee-shop.preview']));
  });
  expect(state()).toMatchObject({ me: null, hasPreview: false });
  await act(async () => { authChanged(null); });
  expect(state()).toMatchObject({ uid: null, me: null, accountStatus: 'idle' });
});

it('does not let an older successful refresh overwrite a newer result', async () => {
  const old = deferred<Account>();
  const newer = deferred<Account>();
  fetchAccount
    .mockResolvedValueOnce(account('a', false, []))
    .mockReturnValueOnce(old.promise)
    .mockReturnValueOnce(newer.promise);
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await act(async () => {
    authChanged(userA);
  });
  fireEvent.click(screen.getByText('Refresh'));
  fireEvent.click(screen.getByText('Refresh'));
  await act(async () => {
    newer.resolve(account('a', false, []));
  });
  await act(async () => {
    old.resolve(account('a', false, ['coffee-shop.preview']));
  });
  expect(state()).toMatchObject({ accountStatus: 'ready', hasPreview: false });
});

it('ignores older successful and failed refresh responses', async () => {
  const old = deferred<Account>();
  const newer = deferred<Account>();
  fetchAccount
    .mockResolvedValueOnce(account('a', false, []))
    .mockReturnValueOnce(old.promise)
    .mockReturnValueOnce(newer.promise);
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await act(async () => {
    authChanged(userA);
  });
  fireEvent.click(screen.getByText('Refresh'));
  fireEvent.click(screen.getByText('Refresh'));
  await act(async () => {
    newer.resolve(account('a', false, ['coffee-shop.preview']));
  });
  await act(async () => {
    old.resolve(null);
  });
  expect(state()).toMatchObject({ accountStatus: 'ready', hasPreview: true });
});

it('unsubscribes and ignores an in-flight response after unmount', async () => {
  const pending = deferred<Account>();
  fetchAccount.mockReturnValue(pending.promise);
  const view = render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await act(async () => {
    authChanged(userA);
  });
  view.unmount();
  await act(async () => {
    pending.resolve(account('a', false, ['coffee-shop.preview']));
  });
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});
