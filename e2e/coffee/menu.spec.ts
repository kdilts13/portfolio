import { expect } from '../fixtures';
import { test, button, customer, row, manage, input, save, dialog } from './coffee';
import { flavors } from '../emulators';

test('A · anonymous menu, stock, sugar-free labels and navigation', async ({ shop, page }) => {
  await customer(page, shop);
  await expect(
    page.getByRole('navigation', { name: 'Flavor categories' }).getByRole('button'),
  ).toHaveText(['Classic', 'Seasonal']);
  await expect(page.getByText('2 of 3 available')).toBeVisible();
  await expect(row(page, 'Vanilla')).toHaveText('VanillaSugar-free option');
  await expect(row(page, 'Mocha')).toHaveText('MochaOut of stock');
  await expect(page.getByText('Mint')).toHaveCount(0);
  await button(page, 'Seasonal').click();
  await expect(page.getByRole('listitem')).toHaveText(['Gingerbread']);
  await button(page, 'Classic').click();
  await expect(row(page, 'Vanilla')).toBeVisible();
});

test('A · missing menu returns 404', async ({ shop, page }) => {
  const missing = 'missing-' + shop;
  const response = page.waitForResponse('**/public/coffee/shops/' + missing + '/menu');
  await page.goto('/coffee/' + missing + '/menu');
  await expect(page.getByRole('alert').filter({ hasText: 'Menu not found' })).toBeVisible();
  expect((await response).status()).toBe(404);
});

test('C/H · name limits and cancel with discard confirmation', async ({ shop, page, alice }) => {
  await manage(page, shop, alice);
  const before = await flavors(shop);
  await button(page, 'Vanilla').click();
  for (const value of ['', '   ']) {
    await input(page).fill(value);
    await expect(save(page)).toBeDisabled();
  }
  await input(page).fill('x'.repeat(81));
  await expect(input(page)).toHaveValue('x'.repeat(80));
  await input(page).fill('Unsaved');
  const confirm = page.waitForEvent('dialog');
  const click = button(page, 'Cancel').click();
  const prompt = await confirm;
  expect(prompt.message()).toContain('Discard');
  await prompt.accept();
  await click;
  await expect(dialog(page)).toHaveCount(0);
  await button(page, 'Vanilla').click();
  await expect(input(page)).toHaveValue('Vanilla');
  expect(await flavors(shop)).toEqual(before);
});
