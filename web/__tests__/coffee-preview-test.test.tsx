import { act, fireEvent, render, screen } from '@testing-library/react';
import type { User } from 'firebase/auth';
import { useAuth } from '../src/context/auth-context';
import { apiFetch } from '../src/lib/api';
import CoffeePreviewTestClient from '../src/app/coffee-preview-test/test-client';

jest.mock('@/context/auth-context', () => ({ useAuth: jest.fn() }));
jest.mock('@/lib/api', () => ({ apiFetch: jest.fn() }));

const user = { uid: 'user-1' } as User;
const mockedFetch = apiFetch as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ user });
});

it('waits for a click and uses the authenticated proxy request', async () => {
  mockedFetch.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ message: 'Success' }),
  });
  render(<CoffeePreviewTestClient />);
  expect(mockedFetch).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Check protected API' }));
  });
  expect(mockedFetch).toHaveBeenCalledWith('/app-api/coffee-preview-test', user, {
    cache: 'no-store',
  });
  expect(screen.getByRole('status')).toHaveTextContent('HTTP 200: Success');
});

it.each([401, 403, 500])('shows HTTP %i safely', async (status) => {
  mockedFetch.mockResolvedValue({
    ok: false,
    status,
    json: async () => {
      throw new Error('no JSON');
    },
  });
  render(<CoffeePreviewTestClient />);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Check protected API' }));
  });
  expect(screen.getByRole('status')).toHaveTextContent(
    `HTTP ${status}: Request was denied or failed.`,
  );
});

it('shows network failures', async () => {
  mockedFetch.mockRejectedValue(new Error('offline'));
  render(<CoffeePreviewTestClient />);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Check protected API' }));
  });
  expect(screen.getByRole('status')).toHaveTextContent(
    'HTTP unavailable: Could not reach the API.',
  );
});

it('prevents overlapping requests', async () => {
  let finish!: (value: unknown) => void;
  mockedFetch.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  render(<CoffeePreviewTestClient />);
  fireEvent.click(screen.getByRole('button', { name: 'Check protected API' }));
  expect(screen.getByRole('button', { name: 'Checking API…' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Checking API…' }));
  expect(mockedFetch).toHaveBeenCalledTimes(1);
  await act(async () => {
    finish({ ok: true, status: 200, json: async () => ({ message: 'Success' }) });
  });
});
