import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/auth-context';
import type { User } from 'firebase/auth';
import { saveFlavor, type Details } from '@/lib/coffee/management';
import Management from '../src/app/coffee/[shopId]/manage/Management';

jest.mock('@/context/auth-context', () => ({ useAuth: jest.fn() }));
jest.mock('@/lib/api', () => ({ apiFetch: jest.fn() }));

const api = apiFetch as jest.Mock;
const auth = useAuth as jest.Mock;
const user = { uid: 'editor' };
const account = { user, loading: false, accountStatus: 'ready' };
const vanilla = {
  id: 'vanilla',
  name: 'Vanilla',
  category: 'classic',
  status: 'available',
  hasSugarFreeOption: true,
  sortOrder: 0,
};
const menu = {
  shopId: 'demo',
  name: 'Coffee Shop',
  categories: [
    { id: 'classic', label: 'Classic' },
    { id: 'fruit', label: 'Fruit' },
  ],
  flavors: [
    vanilla,
    {
      ...vanilla,
      id: 'pear',
      name: 'Pear',
      status: 'unavailable',
      category: 'fruit',
      sortOrder: 1,
    },
    { ...vanilla, id: 'chai', name: 'Chai', status: 'hidden', sortOrder: 2 },
  ],
};
const url = '/app-api/coffee/shops/demo/manage';
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
const failed = (status: number) => ({ ok: false, status });
const page = <Management shopId="demo" />;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const save = () => fireEvent.click(button('Save flavor'));
const dialog = () => within(screen.getByRole('dialog'));
const chooseHidden = () => fireEvent.click(dialog().getByRole('radio', { name: 'Hidden' }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
beforeEach(() => {
  api.mockReset();
  auth.mockReturnValue(account);
});

async function edit() {
  api.mockResolvedValueOnce(ok(menu));
  const rendered = render(page);
  fireEvent.click(await screen.findByText('Vanilla'));
  return rendered;
}

it('waits for auth, offers sign-in and handles account errors without a menu request', () => {
  auth.mockReturnValue({ loading: true });
  const { rerender } = render(page);
  expect(screen.getByRole('status')).toHaveTextContent('Checking');
  auth.mockReturnValue({ loading: false, user: null });
  rerender(<Management shopId="demo" />);
  expect(screen.getByRole('link', { name: /Sign in/ })).toHaveAttribute('href', '/login');
  const refreshMe = jest.fn();
  auth.mockReturnValue({ ...account, accountStatus: 'error', refreshMe });
  rerender(<Management shopId="demo" />);
  fireEvent.click(button('Try again'));
  expect(refreshMe).toHaveBeenCalled();
  auth.mockReturnValue(account);
  rerender(<Management shopId="bad/id" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Invalid shop');
  expect(api).not.toHaveBeenCalled();
});

it.each([
  [401, 'expired'],
  [403, 'access'],
  [404, 'not found'],
  [500, 'couldn’t load'],
] as const)('handles HTTP %i and retries', async (code, message) => {
  api.mockResolvedValueOnce(failed(code)).mockResolvedValueOnce(ok(menu));
  render(page);
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByText('Chai')).toBeNull();
  fireEvent.click(button('Try again'));
  expect(await screen.findByText('Chai')).toBeInTheDocument();
});

it('shows all statuses, filters across categories and links to the public route', async () => {
  api.mockResolvedValueOnce(ok(menu));
  render(page);
  expect(screen.getByRole('status')).toHaveTextContent('Loading flavors');
  expect(await screen.findByText('Vanilla')).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith(url, user, expect.objectContaining({ cache: 'no-store' }));
  expect(button(/Vanilla/)).toHaveTextContent('Sugar-free optionAvailable');
  expect(button(/Chai/)).toHaveTextContent('Hidden');
  expect(button(/Pear/)).toHaveTextContent('Out of stock');
  expect(screen.getByRole('link', { name: /Customer menu/ })).toHaveAttribute(
    'href',
    '/coffee/demo/menu',
  );
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '  CHa ' } });
  expect(screen.queryByText('Vanilla')).toBeNull();
  expect(button(/Chai/)).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Filter by category'), { target: { value: 'fruit' } });
  expect(screen.getByText(/No matching/)).toBeInTheDocument();
});

it('sends only changed fields, blocks duplicate submission and displays the committed result', async () => {
  await edit();
  expect(button('Save flavor')).toBeDisabled();
  chooseHidden();
  let resolve!: React.Dispatch<unknown>;
  api.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  save();
  expect(button('Saving…')).toBeDisabled();
  expect(button('Cancel')).toBeDisabled();
  fireEvent.submit(button('Saving…').closest('form')!);
  expect(api).toHaveBeenCalledTimes(2);
  expect(api).toHaveBeenLastCalledWith(
    url + '/flavors/vanilla',
    user,
    expect.objectContaining({
      method: 'PATCH',
      cache: 'no-store',
      body: JSON.stringify({ status: 'hidden' }),
    }),
  );
  expect(screen.queryByText(/Vanilla saved/)).toBeNull();
  await act(async () => resolve(ok({ ...vanilla, name: 'New Vanilla', status: 'hidden' })));
  expect(screen.getByRole('status')).toHaveTextContent('New Vanilla saved · Hidden');
  expect(button(/New Vanilla/)).toHaveTextContent('Hidden');
});

it('retains edits on network failure, supports cancel protection and retries', async () => {
  await edit();
  fireEvent.change(screen.getByLabelText('Flavor name'), { target: { value: 'Bean' } });
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'fruit' } });
  fireEvent.click(screen.getByRole('checkbox'));
  api.mockRejectedValueOnce(new Error('offline'));
  save();
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t confirm');
  expect(screen.getByLabelText('Flavor name')).toHaveValue('Bean');
  expect(screen.queryByText(/Bean saved/)).toBeNull();
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(button('Cancel'));
  expect(confirm).toHaveBeenCalled();
  confirm.mockRestore();
  const changes = { name: 'Bean', category: 'fruit', hasSugarFreeOption: false };
  api.mockResolvedValueOnce(ok({ ...vanilla, ...changes }));
  save();
  expect(JSON.parse(api.mock.calls[2][2].body)).toEqual(changes);
  expect(await screen.findByText(/Bean saved/)).toBeInTheDocument();
  expect(button(/Bean/)).not.toHaveTextContent('Sugar-free');
});

it('adds a hidden flavor to an empty menu using one UUID through retries', async () => {
  api.mockResolvedValueOnce(ok({ ...menu, flavors: [] }));
  render(page);
  expect(await screen.findByText(/No flavors yet/)).toBeInTheDocument();
  fireEvent.click(button(/Add flavor/));
  expect(dialog().getByRole('radio', { name: 'Hidden' })).toBeChecked();
  fireEvent.change(screen.getByLabelText('Flavor name'), { target: { value: 'Mint' } });
  api.mockResolvedValueOnce(failed(500));
  save();
  await screen.findByRole('alert');
  const [target, , init] = api.mock.calls[1];
  const id = target.split('/').pop();
  expect(id).toMatch(/^[a-f0-9-]{36}$/);
  expect(init.method).toBe('PUT');
  const body = JSON.parse(init.body);
  expect(body).toEqual({
    name: 'Mint',
    category: 'classic',
    status: 'hidden',
    hasSugarFreeOption: false,
  });
  api.mockResolvedValueOnce(ok({ ...body, id, sortOrder: 0 }));
  save();
  expect(await screen.findByText(/Mint saved/)).toBeInTheDocument();
  expect(api.mock.calls[2][0]).toBe(target);
});

it('locks on session loss and only restores the draft to the authorized editor', async () => {
  const { rerender } = await edit();
  chooseHidden();
  api.mockResolvedValueOnce(failed(401));
  save();
  expect(await screen.findByRole('alert')).toHaveTextContent('expired');
  expect(screen.queryByText('Vanilla')).toBeNull();
  auth.mockReturnValue({ ...account, user: { uid: 'someone-else' } });
  api.mockResolvedValueOnce(failed(403));
  rerender(<Management shopId="demo" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('access');
  expect(screen.queryByRole('dialog')).toBeNull();
  auth.mockReturnValue(account);
  api.mockResolvedValueOnce(ok(menu));
  rerender(<Management shopId="demo" />);
  await screen.findByRole('dialog');
  expect(dialog().getByRole('radio', { name: 'Hidden' })).toBeChecked();
});

it('does not let a previous editor’s pending save close a new draft', async () => {
  const { rerender } = await edit();
  chooseHidden();
  let finish!: React.Dispatch<unknown>;
  api.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  save();
  auth.mockReturnValue({ ...account, user: { uid: 'second-editor' } });
  api.mockResolvedValueOnce(ok(menu));
  rerender(<Management shopId="demo" />);
  fireEvent.click(await screen.findByText('Pear'));
  fireEvent.change(screen.getByLabelText('Flavor name'), { target: { value: 'Green Pear' } });
  await act(async () => finish(ok({ ...vanilla, status: 'hidden' })));
  expect(screen.getByLabelText('Flavor name')).toHaveValue('Green Pear');
  expect(screen.queryByText(/Vanilla saved/)).toBeNull();
});

it('does not confirm a mismatched save response or lose the draft after revocation', async () => {
  await edit();
  chooseHidden();
  api.mockResolvedValueOnce(ok(menu.flavors[1])).mockResolvedValueOnce(failed(403));
  save();
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t confirm');
  save();
  expect(await screen.findByText(/doesn’t have access/)).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByText('Chai')).toBeNull();
  expect(screen.getByText(/draft is still/)).toBeInTheDocument();
});

const submitted: Details = {
  name: 'Bean',
  category: 'fruit',
  status: 'hidden',
  hasSugarFreeOption: false,
};

describe.each([false, true])('save response validation (create=%s)', (create) => {
  it.each([
    { name: 'Vanilla' },
    { category: 'classic' },
    { status: 'available' },
    { hasSugarFreeOption: true },
  ])('rejects a contradictory submitted field %p', async (contradiction) => {
    const id = create ? crypto.randomUUID() : vanilla.id;
    api.mockResolvedValueOnce(ok({ ...vanilla, ...submitted, id, ...contradiction }));
    await expect(saveFlavor(user as User, 'demo', id, create, submitted)).rejects.toMatchObject({
      status: 500,
    });
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('accepts the backend-normalized name while preserving non-breaking spaces', async () => {
    const id = create ? crypto.randomUUID() : vanilla.id;
    const name = '\u00a0Bean\u00a0';
    api.mockResolvedValueOnce(ok({ ...vanilla, ...submitted, id, name }));
    await expect(
      saveFlavor(user as User, 'demo', id, create, { ...submitted, name: `\u2003 ${name} \u2003` }),
    ).resolves.toMatchObject({ name });
    expect(api).toHaveBeenCalledTimes(1);
  });
});

it('accepts concurrent changes to all fields omitted from a PATCH', async () => {
  const committed = { ...vanilla, ...submitted };
  api.mockResolvedValueOnce(ok(committed));
  await expect(
    saveFlavor(user as User, 'demo', vanilla.id, false, { name: ' Bean ' }),
  ).resolves.toEqual(committed);
  expect(api).toHaveBeenCalledTimes(1);
});

it('retains a contradictory creation draft and retries with the original ID', async () => {
  api.mockResolvedValueOnce(ok(menu));
  render(page);
  fireEvent.click(await screen.findByRole('button', { name: /Add flavor/ }));
  fireEvent.change(screen.getByLabelText('Flavor name'), { target: { value: 'Bean' } });
  api.mockImplementationOnce(async (target) =>
    ok({
      ...vanilla,
      id: target.split('/').pop(),
      name: 'Wrong',
      status: 'hidden',
      hasSugarFreeOption: false,
    }),
  );
  save();
  expect(await screen.findByRole('alert')).toHaveTextContent('confirm the save');
  expect(screen.getByLabelText('Flavor name')).toHaveValue('Bean');
  expect(screen.queryByRole('status')).toBeNull();
  expect(button('Save flavor')).toBeEnabled();
  const [target, , init] = api.mock.calls[1];
  api.mockResolvedValueOnce(
    ok({ ...JSON.parse(init.body), id: target.split('/').pop(), sortOrder: 3 }),
  );
  save();
  expect(await screen.findByText(/Bean saved/)).toBeInTheDocument();
  expect(api.mock.calls[2][0]).toBe(target);
});

it('ignores a slow response from a previous shop and fails closed for mismatched data', async () => {
  let finish!: React.Dispatch<unknown>;
  api
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(ok(menu));
  const { rerender } = render(page);
  rerender(<Management shopId="different" />);
  await screen.findByRole('alert');
  await act(async () => finish(ok(menu)));
  expect(screen.queryByText('Vanilla')).toBeNull();
});
