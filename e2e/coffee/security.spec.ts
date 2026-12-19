import { randomUUID } from 'node:crypto';
import { expect } from '../fixtures';
import { api, localFetch } from '../local';
import { flavors, type Account } from '../emulators';
import {
  test,
  button,
  login,
  manage,
  input,
  save,
  dialog,
  membership,
  customer,
  ready,
} from './coffee';

const create = {
  name: 'Forbidden',
  category: 'classic',
  status: 'available',
  hasSugarFreeOption: false,
};

function request(shop: string, account?: Account, method = 'GET', id?: string, body?: object) {
  return localFetch(api + '/api/coffee/shops/' + shop + '/manage' + (id ? '/flavors/' + id : ''), {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(account && { Authorization: 'Bearer ' + account.idToken }),
    },
    body: JSON.stringify(body),
  });
}

async function denied(shop: string, code: number, account?: Account) {
  const before = await flavors(shop);
  expect((await request(shop, account)).status).toBe(code);
  expect((await request(shop, account, 'PATCH', 'vanilla', { status: 'hidden' })).status).toBe(
    code,
  );
  expect(await flavors(shop)).toEqual(before);
  expect((await request(shop, account, 'PUT', randomUUID(), create)).status).toBe(code);
  expect(await flavors(shop)).toEqual(before);
}

test('B · signed out, approved preview user and wrong shop cannot read or write', async ({
  shop,
  other,
  page,
  alice,
  outsider,
}) => {
  await page.goto('/coffee/' + shop + '/manage');
  await expect(page.getByRole('link', { name: /Sign in/ })).toBeVisible();
  await expect(button(page, 'Vanilla')).toHaveCount(0);
  await denied(shop, 401);
  await login(page, outsider);
  await page.goto('/coffee/' + shop + '/manage');
  await expect(page.getByText(/Ask the owner for access/)).toBeVisible();
  await expect(button(page, 'Mint')).toHaveCount(0);
  await denied(shop, 403, outsider);
  await denied(other, 403, alice);
  const allowed = await request(shop, alice);
  expect(allowed.status).toBe(200);
  expect((await allowed.json()).flavors).toContainEqual(
    expect.objectContaining({ id: 'mint', status: 'hidden' }),
  );
});

test('E · revocation rejects the save and restoration recovers the draft', async ({
  sandbox,
  shop,
  alice,
  page,
}) => {
  await manage(page, shop, alice);
  const before = await flavors(shop);
  await button(page, 'Vanilla').click();
  await input(page).fill('Private draft');
  await sandbox.membership(alice, membership());
  const response = page.waitForResponse('**/manage/flavors/vanilla');
  await save(page).click();
  expect((await response).status()).toBe(403);
  await expect(page.getByText(/Ask the owner for access/)).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText(/Vanilla|Mint|Gingerbread/)).toHaveCount(0);
  expect(await flavors(shop)).toEqual(before);
  await sandbox.membership(alice, membership(shop));
  await button(page, 'Try again').click();
  await expect(input(page)).toHaveValue('Private draft');
  expect(await flavors(shop)).toEqual(before);
});

test('E · existing management tab notices employee sign-in from the login tab', async ({
  shop,
  alice,
  page,
}) => {
  await page.goto('/coffee/' + shop + '/manage');
  const opened = page.context().waitForEvent('page');
  await page.getByRole('link', { name: /Sign in/ }).click();
  const account = await opened;
  await account.waitForURL('**/login');
  await login(account, alice);
  await page.bringToFront();
  await ready(page);
});

test('E · sign-out and account switch conceal the previous draft', async ({
  shop,
  alice,
  bob,
  page,
}) => {
  await manage(page, shop, alice);
  const before = await flavors(shop);
  const opened = page.context().waitForEvent('page');
  await page.getByRole('link', { name: /Account/ }).click();
  const account = await opened;
  await expect(button(account, 'Sign out')).toBeVisible();
  await button(page, 'Vanilla').click();
  await input(page).fill('Private draft');
  await button(account, 'Sign out').click();
  await expect(button(account, /^Sign in$/)).toBeVisible();
  await page.bringToFront();
  await expect(page.getByRole('link', { name: /Sign in/ })).toBeVisible();
  await expect(dialog(page)).toHaveCount(0, { timeout: 1000 });
  await expect(save(page)).toHaveCount(0);
  await expect(input(page)).toHaveCount(0);
  await expect(button(page, 'Vanilla')).toHaveCount(0);
  expect(await flavors(shop)).toEqual(before);
  await test.info().attach('management after sign-out', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await customer(await page.context().newPage(), shop);
  await login(account, bob);
  await page.bringToFront();
  await test
    .info()
    .attach('account switch', { body: await account.screenshot(), contentType: 'image/png' });
  expect(await flavors(shop)).toEqual(before);
  await expect(dialog(page)).toHaveCount(0);
  await ready(page);
  await button(page, 'Vanilla').click();
  await expect(input(page)).toHaveValue('Vanilla');
  await button(page, 'Cancel').click();
  await button(account, 'Sign out').click();
  await expect(page.getByRole('link', { name: /Sign in/ })).toBeVisible();
  await login(account, alice);
  await expect(input(page)).toHaveValue('Private draft');
  expect(await flavors(shop)).toEqual(before);
});

test('H · invalid changes and protected fields leave every document intact', async ({
  shop,
  alice,
}) => {
  const before = await flavors(shop);
  for (const changes of [
    { name: '' },
    { name: '   ' },
    { name: 'x'.repeat(81) },
    { name: 'a\nb' },
    { category: 'missing' },
    { category: '!bad' },
    { status: 'sold' },
    { hasSugarFreeOption: 'false' },
    { hasSugarFreeOption: 1 },
    { name: null },
    { unknown: true },
    { sortOrder: 99 },
    { createdAt: '2020-01-01' },
    { updatedAt: null },
    { id: 'mint' },
  ]) {
    await test.step(JSON.stringify(changes), async () => {
      expect((await request(shop, alice, 'PATCH', 'vanilla', changes)).status).toBe(400);
      expect(await flavors(shop)).toEqual(before);
      expect(
        (await request(shop, alice, 'PUT', randomUUID(), { ...create, ...changes })).status,
      ).toBe(400);
      expect(await flavors(shop)).toEqual(before);
    });
  }
  expect((await request(shop, alice, 'PATCH', 'bad.id', { name: 'Bad' })).status).toBe(400);
  expect((await request(shop, alice, 'PUT', 'not-a-uuid', create)).status).toBe(400);
  expect((await request(shop, alice, 'PUT', randomUUID(), { name: 'Incomplete' })).status).toBe(
    400,
  );
  expect(await flavors(shop)).toEqual(before);
});
