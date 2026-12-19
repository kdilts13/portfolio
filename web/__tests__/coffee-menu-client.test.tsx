import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import MenuClient from '../src/app/coffee/[shopId]/menu/MenuClient';

const originalFetch = global.fetch;
const menu = { shopId: 'demo', name: 'Coffee Shop', categories: [{ id: 'classic', label: 'Classic' }],
  flavors: [{ id: 'vanilla', name: 'Vanilla', category: 'classic', status: 'available', hasSugarFreeOption: true }] };
const success = (value = menu) => ({ ok: true, status: 200, json: async () => value });

beforeEach(() => { global.fetch = jest.fn(); });
afterEach(() => { global.fetch = originalFetch; });

it('loads and renders the configured shop through the public API', async () => {
  (global.fetch as jest.Mock).mockResolvedValue(success());
  render(<MenuClient shopId="demo" />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading menu');
  expect(screen.getByRole('heading', { level: 1, name: 'Loading menu' })).toContainElement(
    document.querySelector('.menu-heading-skeleton'),
  );
  expect(document.querySelector('.menu-heading-skeleton')).toHaveAttribute('aria-hidden', 'true');
  expect(screen.queryByRole('heading', { name: 'Coffee Menu' })).not.toBeInTheDocument();
  expect(screen.queryByText('Vanilla')).not.toBeInTheDocument();
  expect(await screen.findByText('Vanilla')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Coffee Shop' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Loading menu' })).not.toBeInTheDocument();
  expect(screen.getByText('Sugar-free option')).toBeInTheDocument();
});

it('shows failure and retries through loading to success', async () => {
  let resolveRetry!: (value: ReturnType<typeof success>) => void;
  (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network'))
    .mockImplementationOnce(() => new Promise((resolve) => { resolveRetry = resolve; }));
  render(<MenuClient shopId="demo" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Try Again' }));
  expect(screen.getByRole('status')).toHaveTextContent('Loading menu');
  expect(screen.getByRole('heading', { name: 'Loading menu' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Coffee Menu' })).not.toBeInTheDocument();
  await act(async () => { resolveRetry(success()); });
  expect(await screen.findByText('Vanilla')).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

it('shows a distinct missing-shop state and a malformed-data failure', async () => {
  (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 404 });
  const { rerender } = render(<MenuClient shopId="missing" />);
  expect(await screen.findByText('Menu not found')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Coffee Menu' })).toBeInTheDocument();
  (global.fetch as jest.Mock).mockResolvedValueOnce(success({ ...menu, shopId: 'bad' }));
  rerender(<MenuClient shopId="demo" />);
  expect(await screen.findByText('Menu temporarily unavailable')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Coffee Menu' })).toBeInTheDocument();
});

it('rejects an invalid link before fetching', () => {
  render(<MenuClient shopId="Bad_ID" />);
  expect(screen.getByText('Invalid menu link')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Coffee Menu' })).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
});

it('ignores an obsolete response after shop ID changes', async () => {
  let resolveFirst!: (value: ReturnType<typeof success>) => void;
  (global.fetch as jest.Mock).mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
    .mockResolvedValueOnce(success({ ...menu, shopId: 'new-shop', name: 'New Shop' }));
  const { rerender } = render(<MenuClient shopId="demo" />);
  rerender(<MenuClient shopId="new-shop" />);
  expect(await screen.findByRole('heading', { name: 'New Shop' })).toBeInTheDocument();
  await act(async () => { resolveFirst(success()); });
  await waitFor(() => expect(screen.getByRole('heading', { name: 'New Shop' })).toBeInTheDocument());
  expect(screen.queryByRole('heading', { name: 'Coffee Shop' })).not.toBeInTheDocument();
});
