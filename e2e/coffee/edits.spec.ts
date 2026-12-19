import { expect } from '../fixtures';
import { flavors, str } from '../emulators';
import { test, button, customer, row, manage, input, commit, ready, dialog } from './coffee';

test('C/D · warm menu follows stock, hiding, restoration, name, category and sugar-free changes', async ({
  shop,
  page,
  alice,
  newPage,
}) => {
  const guest = await newPage();
  await manage(page, shop, alice);
  const original = (await flavors(shop)).vanilla.fields;
  let loaded = Date.now();
  await customer(guest, shop);
  await expect(row(guest, 'Vanilla')).toBeVisible();
  async function refresh() {
    const start = Date.now();
    await guest.reload();
    await ready(guest);
    expect(Date.now() - loaded, 'must refresh inside the 60s cache lifetime').toBeLessThan(55000);
    loaded = start;
  }
  for (const [label, status] of [
    ['Out of stock', 'unavailable'],
    ['Hidden', 'hidden'],
    ['Available', 'available'],
  ]) {
    await button(page, 'Vanilla').click();
    await page.getByRole('radio', { name: label }).check();
    await commit(page, 'Vanilla');
    await refresh();
    if (status === 'hidden') await expect(row(guest, 'Vanilla')).toHaveCount(0);
    else {
      await expect(row(guest, 'Vanilla')).toBeVisible();
      await expect(row(guest, 'Vanilla').getByText('Out of stock')).toHaveCount(
        status === 'available' ? 0 : 1,
      );
    }
    await page.reload();
    await expect(button(page, 'Vanilla')).toContainText(label);
    expect((await flavors(shop)).vanilla.fields.status).toEqual(str(status));
  }
  await button(page, 'Vanilla').click();
  await input(page).fill('French Vanilla');
  await dialog(page).getByRole('combobox').selectOption('seasonal');
  await page.getByRole('checkbox').uncheck();
  await commit(page, 'French Vanilla');
  await refresh();
  await expect(row(guest, 'Vanilla')).toHaveCount(0);
  await button(guest, 'Seasonal').click();
  await expect(row(guest, 'French Vanilla')).toHaveText('French Vanilla');
  await page.reload();
  await page.getByLabel('Filter by category').selectOption('seasonal');
  await expect(button(page, 'French Vanilla')).not.toContainText('Sugar-free');
  const edited = (await flavors(shop)).vanilla.fields;
  expect(edited).toMatchObject({
    name: str('French Vanilla'),
    category: str('seasonal'),
    hasSugarFreeOption: { booleanValue: false },
    createdAt: original.createdAt,
    sortOrder: original.sortOrder,
  });
  expect(edited.updatedAt).not.toEqual(original.updatedAt);
  await button(page, 'French Vanilla').click();
  await page.getByRole('checkbox').check();
  await commit(page, 'French Vanilla');
  await refresh();
  await button(guest, 'Seasonal').click();
  await expect(row(guest, 'French Vanilla')).toContainText('Sugar-free option');
  await page.reload();
  await expect(button(page, 'French Vanilla')).toContainText('Sugar-free');
  expect((await flavors(shop)).vanilla.fields.hasSugarFreeOption.booleanValue).toBe(true);
});

test('C/D · new hidden flavor appends and publishes immediately', async ({
  shop,
  page,
  alice,
  newPage,
}) => {
  const guest = await newPage();
  await manage(page, shop, alice);
  await button(page, 'Add flavor').click();
  await expect(page.getByRole('radio', { name: 'Hidden' })).toBeChecked();
  await input(page).fill('Rose');
  await commit(page, 'Rose');
  await page.reload();
  await expect(button(page, 'Rose')).toContainText('Hidden');
  const docs = await flavors(shop);
  const [id, created] = Object.entries(docs).find(
    ([, doc]) => doc.fields.name.stringValue === 'Rose',
  )!;
  expect(id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  expect(created.fields).toMatchObject({
    status: str('hidden'),
    sortOrder: { integerValue: '5' },
    createdAt: { timestampValue: expect.any(String) },
    updatedAt: { timestampValue: expect.any(String) },
  });
  const start = Date.now();
  await customer(guest, shop);
  await expect(row(guest, 'Rose')).toHaveCount(0);
  await button(page, 'Rose').click();
  await page.getByRole('radio', { name: 'Available' }).check();
  await commit(page, 'Rose');
  await guest.reload();
  await expect(row(guest, 'Rose')).toHaveText('Rose');
  expect(Date.now() - start).toBeLessThan(55000);
  await page.reload();
  await expect(button(page, 'Rose')).toContainText('Available');
  expect((await flavors(shop))[id].fields.status).toEqual(str('available'));
});

test('G · stale editors merge different fields and create distinct documents concurrently', async ({
  shop,
  page,
  alice,
  bob,
  newPage,
}) => {
  const second = await newPage();
  await Promise.all([manage(page, shop, alice), manage(second, shop, bob)]);
  await Promise.all([button(page, 'Vanilla').click(), button(second, 'Vanilla').click()]);
  await input(page).fill('Vanilla Bean');
  await second.getByRole('radio', { name: 'Out of stock' }).check();
  await commit(page, 'Vanilla Bean');
  await commit(second, 'Vanilla Bean');
  for (const tab of [page, second]) {
    await tab.reload();
    await expect(button(tab, 'Vanilla Bean')).toContainText('Out of stock');
    await button(tab, 'Add flavor').click();
  }
  const before = await flavors(shop);
  expect(before.vanilla.fields).toMatchObject({
    name: str('Vanilla Bean'),
    status: str('unavailable'),
  });
  await input(page).fill('Hazelnut');
  await input(second).fill('Pistachio');
  await Promise.all([commit(page, 'Hazelnut'), commit(second, 'Pistachio')]);
  const after = await flavors(shop);
  expect(after).toMatchObject(before);
  const added = Object.keys(after).filter((id) => !(id in before));
  expect(added.map((id) => after[id].fields.name.stringValue).sort()).toEqual([
    'Hazelnut',
    'Pistachio',
  ]);
  await page.reload();
  await expect(button(page, 'Hazelnut')).toBeVisible();
  await expect(button(page, 'Pistachio')).toBeVisible();
  await customer(second, shop);
  await expect(row(second, 'Vanilla Bean')).toContainText('Out of stock');
});
