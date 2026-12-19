import { test as base, expect } from '../fixtures';
import { type Account, type Sandbox, str } from '../emulators';
import type { Page } from '@playwright/test';
import { openLogin } from '../local';

export const name = 'Juniper Coffee';
export const longName = 'Dark Chocolate Toasted Marshmallow with Sea Salt and Brown Butter';
const categories = [
  ['classic', 'Classic'],
  ['seasonal', 'Seasonal'],
].map(([id, label]) => ({
  mapValue: { fields: { id: str(id), label: str(label) } },
}));
const menu = { name: str(name), categories: { arrayValue: { values: categories } } };
export const membership = (shop?: string) => ({
  coffeeShops: { mapValue: { fields: shop ? { [shop]: str('editor') } : {} } },
});

async function seed(sandbox: Sandbox) {
  const shop = await sandbox.shop(menu);
  const timestamp = { timestampValue: '2025-01-01T00:00:00Z' };
  const rows = [
    ['vanilla', 'Vanilla', 'classic', 'available', true],
    ['mocha', 'Mocha', 'classic', 'unavailable', false],
    ['mint', 'Mint', 'classic', 'hidden', true],
    ['chocolate', longName, 'classic', 'available', false],
    ['ginger', 'Gingerbread', 'seasonal', 'available', false],
  ] as const;
  for (const [order, [id, label, category, status, sugar]] of rows.entries()) {
    await sandbox.seed(shop, id, {
      name: str(label),
      category: str(category),
      status: str(status),
      hasSugarFreeOption: { booleanValue: sugar },
      sortOrder: { integerValue: String(order) },
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  return shop;
}

const employee = (sandbox: Sandbox, shop: string) =>
  sandbox.account({
    approved: { booleanValue: false },
    permissions: { arrayValue: {} },
    ...membership(shop),
  });

export const test = base.extend<{
  shop: string;
  other: string;
  alice: Account;
  bob: Account;
  outsider: Account;
}>({
  shop: async ({ sandbox }, use) => use(await seed(sandbox)),
  other: async ({ sandbox }, use) => use(await seed(sandbox)),
  alice: async ({ sandbox, shop }, use) => use(await employee(sandbox, shop)),
  bob: async ({ sandbox, shop }, use) => use(await employee(sandbox, shop)),
  outsider: async ({ sandbox }, use) =>
    use(
      await sandbox.account({
        approved: { booleanValue: true },
        permissions: { arrayValue: { values: [str('coffee-shop.preview')] } },
      }),
    ),
});

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
export const row = (page: Page, text: string) =>
  page.getByRole('listitem').filter({ hasText: text });
export const input = (page: Page) => page.getByLabel('Flavor name');
export const save = (page: Page) => button(page, 'Save flavor');
export const dialog = (page: Page) => page.getByRole('dialog');
export const notice = (page: Page) => page.getByRole('main').getByRole('status');

export async function login(page: Page, account: Account) {
  await openLogin(page);
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await button(page, /^Sign in$/).click();
  await expect(page.getByText(account.email, { exact: true })).toBeVisible();
}

export async function ready(page: Page) {
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

export async function manage(page: Page, shop: string, account: Account) {
  await login(page, account);
  await page.goto('/coffee/' + shop + '/manage');
  await ready(page);
}

export async function customer(page: Page, shop: string) {
  await page.goto('/coffee/' + shop + '/menu');
  await ready(page);
}

export async function commit(page: Page, label: string) {
  await save(page).click();
  await expect(notice(page)).toContainText(label + ' saved');
  await expect(dialog(page)).toHaveCount(0);
}
