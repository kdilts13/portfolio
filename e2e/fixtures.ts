import { test as base, type Page } from '@playwright/test';
import { localOnly, preflight, verifyEmulators } from './local';
import { Sandbox } from './emulators';

export const test = base.extend<
  {
    sandbox: Sandbox;
    newPage: () => Promise<Page>;
  },
  { verifyListeners: () => void }
>({
  verifyListeners: [
    async ({ browser }, use) => {
      await use(await preflight(browser));
    },
    { scope: 'worker', timeout: 60000 },
  ],

  sandbox: async ({ verifyListeners }, use) => {
    verifyListeners();
    await verifyEmulators();
    const sandbox = new Sandbox();
    try {
      await use(sandbox);
    } finally {
      await sandbox.dispose();
    }
  },

  context: async ({ context }, use) => {
    await localOnly(context);
    await use(context);
  },

  newPage: async ({ browser }, use) => {
    const pages: Page[] = [];
    try {
      await use(async () => {
        const page = await browser.newPage();
        pages.push(page);
        await localOnly(page.context());
        return page;
      });
    } finally {
      await Promise.all(pages.map((page) => page.context().close()));
    }
  },
});
export { expect } from '@playwright/test';
