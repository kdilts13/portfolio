import { useEffect } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { User } from 'firebase/auth';
import { useAuth } from '../src/context/auth-context';
import { RequirePermission } from '../src/components/auth/RequirePermission';

jest.mock('@/context/auth-context', () => ({ useAuth: jest.fn() }));

const mockedAuth = useAuth as jest.MockedFunction<typeof useAuth>;
const user = { uid: 'user-1' } as User;
const refreshMe = jest.fn<Promise<void>, []>();
type AuthValue = ReturnType<typeof useAuth>;

function authState(overrides: Partial<AuthValue> = {}): AuthValue {
  return {
    user: null,
    me: null,
    loading: false,
    accountStatus: 'idle',
    hasPermission: jest.fn(() => false),
    refreshMe,
    ...overrides,
  };
}

function setAuth(value: AuthValue) {
  mockedAuth.mockReturnValue(value);
}

function guard(permission = 'coffee-shop.preview') {
  return (
    <RequirePermission permission={permission}>
      <div>Protected content</div>
    </RequirePermission>
  );
}

function expectHidden() {
  expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
}

beforeEach(() => {
  jest.clearAllMocks();
  refreshMe.mockResolvedValue();
});

it('shows loading during authentication initialization', () => {
  setAuth(authState({ loading: true }));
  render(guard());
  expect(screen.getByRole('status')).toHaveTextContent('Loading your account');
  expectHidden();
});

it('offers a login link when signed out', () => {
  setAuth(authState());
  render(guard());
  expect(screen.getByText('Sign in required')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  expectHidden();
});

it('shows loading while an account or refresh is pending', () => {
  setAuth(authState({ user, loading: true, accountStatus: 'loading' }));
  render(guard());
  expect(screen.getByText('Checking access')).toBeInTheDocument();
  expectHidden();
});

it('shows a retry when account retrieval fails', async () => {
  setAuth(authState({ user, accountStatus: 'error' }));
  render(guard());
  expect(screen.getByText('Access unavailable')).toBeInTheDocument();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  });
  expect(refreshMe).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  expectHidden();
});

it('denies approved users without permission and offers navigation and refresh', async () => {
  setAuth(
    authState({
      user,
      me: { uid: 'user-1', email: 'a@example.com', approved: true, permissions: [] },
      accountStatus: 'ready',
    }),
  );
  render(guard());
  expect(screen.getByText('Access denied')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Refresh access' }));
  });
  expect(refreshMe).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Refresh access' })).toBeEnabled();
  expectHidden();
});

it('renders children for an unapproved user with a matching arbitrary permission', () => {
  const hasPermission = jest.fn((permission: string) => permission === 'future.feature');
  setAuth(
    authState({
      user,
      me: {
        uid: 'user-1',
        email: 'a@example.com',
        approved: false,
        permissions: ['future.feature'],
      },
      accountStatus: 'ready',
      hasPermission,
    }),
  );
  render(guard('future.feature'));
  expect(screen.getByText('Protected content')).toBeInTheDocument();
  expect(hasPermission).toHaveBeenCalledWith('future.feature');
  expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
});

it('denies a different permission or inconsistent state', () => {
  setAuth(authState({ user, accountStatus: 'ready', hasPermission: () => false }));
  const view = render(guard());
  expectHidden();
  setAuth(authState({ user, accountStatus: 'idle', hasPermission: () => true }));
  view.rerender(guard());
  expect(screen.getByText('Access unavailable')).toBeInTheDocument();
  expectHidden();
});

it('unmounts protected children across sign-out, loading, revocation, and errors', () => {
  const effect = jest.fn();
  function Protected() {
    useEffect(effect, []);
    return <div>Protected content</div>;
  }
  const content = () => (
    <RequirePermission permission="coffee-shop.preview">
      <Protected />
    </RequirePermission>
  );
  const authorized = authState({ user, accountStatus: 'ready', hasPermission: () => true });
  setAuth(authorized);
  const view = render(content());
  expect(effect).toHaveBeenCalledTimes(1);
  for (const next of [
    authState(),
    authState({ user, loading: true, accountStatus: 'loading' }),
    authState({ user, accountStatus: 'ready' }),
    authState({ user, accountStatus: 'error' }),
  ]) {
    setAuth(next);
    view.rerender(content());
    expectHidden();
  }
  expect(effect).toHaveBeenCalledTimes(1);
});

it('does not mount protected children before authorization, including during an account switch', () => {
  const effect = jest.fn();
  function Protected() {
    useEffect(effect, []);
    return <div>Protected content</div>;
  }
  const content = () => <RequirePermission permission="coffee-shop.preview"><Protected /></RequirePermission>;
  setAuth(authState({ user, accountStatus: 'ready' }));
  const view = render(content());
  expectHidden();
  expect(effect).not.toHaveBeenCalled();
  setAuth(authState({ user: { uid: 'user-2' } as User, loading: true, accountStatus: 'loading' }));
  view.rerender(content());
  expectHidden();
  expect(effect).not.toHaveBeenCalled();
});

it('reveals children after permission assignment and hides them while refreshing', () => {
  setAuth(authState({ user, accountStatus: 'ready' }));
  const view = render(guard());
  expectHidden();
  setAuth(authState({ user, accountStatus: 'ready', hasPermission: () => true }));
  view.rerender(guard());
  expect(screen.getByText('Protected content')).toBeInTheDocument();
  setAuth(authState({ user, accountStatus: 'loading', loading: true }));
  view.rerender(guard());
  expectHidden();
});

it('does not start overlapping retries', async () => {
  let finish!: () => void;
  refreshMe.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  setAuth(authState({ user, accountStatus: 'error' }));
  render(guard());
  const button = screen.getByRole('button', { name: 'Try again' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(refreshMe).toHaveBeenCalledTimes(1);
  expect(button).toBeDisabled();
  await act(async () => {
    finish();
  });
  expect(button).toBeEnabled();
});
