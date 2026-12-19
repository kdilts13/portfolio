import type { Page } from '@playwright/test';
import { expect } from '../fixtures';
import { flavors, str } from '../emulators';
import { test, button, manage, input, save, commit, notice, dialog } from './coffee';

const writes = '**/manage/flavors/*';

async function unconfirmed(page: Page, value: string) {
  await expect(dialog(page).getByRole('alert')).toContainText('confirm the save');
  await expect(input(page)).toHaveValue(value);
  await expect(notice(page)).toHaveCount(0);
  await expect(save(page)).toBeEnabled();
}

test('F · interrupted PATCH retains input and blocks duplicate submissions during retry', async ({
  shop,
  page,
  alice,
}) => {
  await manage(page, shop, alice);
  const before = await flavors(shop);
  await button(page, 'Vanilla').click();
  await input(page).fill('Bean');
  await page.route(writes, (route) => route.abort('internetdisconnected'), { times: 1 });
  await save(page).click();
  await unconfirmed(page, 'Bean');
  expect(await flavors(shop)).toEqual(before);

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let attempts = 0;
  await page.route(writes, async (route) => {
    attempts++;
    await gate;
    await route.continue();
  });
  try {
    const pending = page.waitForRequest(writes);
    await save(page).dblclick();
    await pending;
    await expect(button(page, 'Saving')).toBeDisabled();
    await expect(input(page)).toBeDisabled();
    await expect(button(page, 'Cancel')).toBeDisabled();
    await page.keyboard.press('Enter');
    await expect(notice(page)).toHaveCount(0);
  } finally {
    release();
  }
  await expect(notice(page)).toContainText('Bean saved');
  expect(attempts).toBe(1);
  expect((await flavors(shop)).vanilla.fields.name).toEqual(str('Bean'));
});

test('F · lose the response after a real PUT commits and retry the same UUID', async ({
  shop,
  page,
  alice,
}) => {
  await manage(page, shop, alice);
  const before = await flavors(shop);
  await button(page, 'Add flavor').click();
  await input(page).fill('Coconut');
  const urls: string[] = [];
  let upstream = 0;
  await page.route(writes, async (route) => {
    urls.push(route.request().url());
    if (urls.length > 1) return route.continue();
    const result = await route.fetch({ maxRedirects: 0 });
    upstream = result.status();
    await route.abort('connectionreset');
  });
  await save(page).click();
  await unconfirmed(page, 'Coconut');
  expect(upstream).toBe(200);
  const committed = await flavors(shop);
  expect(Object.keys(committed)).toHaveLength(Object.keys(before).length + 1);
  const id = urls[0].split('/').pop()!;
  expect(committed[id].fields.name).toEqual(str('Coconut'));
  await commit(page, 'Coconut');
  expect(urls).toEqual([urls[0], urls[0]]);
  expect(await flavors(shop)).toEqual(committed);
  await page.reload();
  await expect(button(page, 'Coconut')).toHaveCount(1);
});

test('F · simulated malformed and wrong-ID 200 responses cannot confirm a save', async ({
  shop,
  page,
  alice,
}) => {
  await manage(page, shop, alice);
  const before = await flavors(shop);
  await button(page, 'Vanilla').click();
  await input(page).fill('Bean');
  const valid = {
    name: 'Bean',
    category: 'classic',
    status: 'available',
    hasSugarFreeOption: true,
    sortOrder: 0,
  };
  for (const body of [
    '{',
    JSON.stringify({ ...valid, id: 'vanilla', status: 'bad' }),
    JSON.stringify({ ...valid, id: 'mint' }),
  ]) {
    await page.route(
      writes,
      (route) => route.fulfill({ status: 200, contentType: 'application/json', body }),
      { times: 1 },
    );
    const received = page.waitForResponse(writes);
    await save(page).click();
    expect((await received).status()).toBe(200);
    await unconfirmed(page, 'Bean');
    expect(await flavors(shop)).toEqual(before);
  }
  await commit(page, 'Bean');
});

test('F · a simulated same-ID 200 contradicting the submitted name cannot confirm a save', async ({
  shop,
  page,
  alice,
}) => {
  await manage(page, shop, alice);
  const before = await flavors(shop);
  await button(page, 'Vanilla').click();
  await input(page).fill('Bean');
  await page.route(
    writes,
    (route) =>
      route.fulfill({
        status: 200,
        json: {
          id: 'vanilla',
          name: 'Vanilla',
          category: 'classic',
          status: 'available',
          hasSugarFreeOption: true,
          sortOrder: 0,
        },
      }),
    { times: 1 },
  );
  const received = page.waitForResponse(writes);
  await save(page).click();
  const response = await received;
  expect(response.request().postDataJSON()).toEqual({ name: 'Bean' });
  expect(response.status()).toBe(200);
  await expect(dialog(page).getByRole('alert').or(notice(page))).toBeVisible();
  expect(await flavors(shop)).toEqual(before);
  await expect(notice(page)).toHaveCount(0, { timeout: 2000 });
  await unconfirmed(page, 'Bean');
});

test('F · contradictory creation stays unconfirmed and retries with normalized name and the same UUID', async ({
  shop,
  page,
  alice,
}) => {
  await manage(page, shop, alice);
  const before = await flavors(shop);
  await button(page, 'Add flavor').click();
  await input(page).fill('  Coconut  ');
  const urls: string[] = [];
  await page.route(writes, (route) => {
    urls.push(route.request().url());
    if (urls.length > 1) return route.continue();
    return route.fulfill({
      status: 200,
      json: {
        ...route.request().postDataJSON(),
        id: urls[0].split('/').pop(),
        name: 'Wrong',
        sortOrder: 5,
      },
    });
  });
  await save(page).click();
  await unconfirmed(page, '  Coconut  ');
  expect(await flavors(shop)).toEqual(before);
  await commit(page, 'Coconut');
  expect(urls).toEqual([urls[0], urls[0]]);
  const committed = await flavors(shop);
  expect(Object.keys(committed)).toHaveLength(Object.keys(before).length + 1);
  expect(committed[urls[0].split('/').pop()!].fields.name).toEqual(str('Coconut'));
});
