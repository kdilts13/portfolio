import type { Page, Locator } from '@playwright/test';
import { expect } from '../fixtures';
import { test, button, customer, manage, longName, dialog, input, save } from './coffee';

async function capture(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const path = test.info().outputPath(label + '.png');
  await page.screenshot({ path, fullPage: label !== 'editor' });
  await test.info().attach(label, { path, contentType: 'image/png' });
  const issues = await page.getByRole('main').evaluate((main) => {
    const failures: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) failures.push('page overflow');
    for (const element of main.querySelectorAll<HTMLElement>(
      'button, li, h1, h2, span, small, label, select, input, dialog',
    )) {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height || getComputedStyle(element).opacity === '0') continue;
      if (
        rect.left < -1 ||
        rect.right > innerWidth + 1 ||
        (element.scrollWidth > element.clientWidth + 1 && element.clientWidth > 0) ||
        (element.tagName !== 'DIALOG' &&
          element.clientHeight > 0 &&
          element.scrollHeight > element.clientHeight + 1)
      )
        failures.push(element.outerHTML.slice(0, 130));
    }
    return failures;
  });
  expect.soft(issues, label + ' clipping').toEqual([]);
}

test('I · cancel and successful save restore focus to the invoking control', async ({
  shop,
  page,
  alice,
}) => {
  await manage(page, shop, alice);
  const trigger = button(page, 'Vanilla');
  await trigger.press('Enter');
  await input(page).fill('Private draft');
  await input(page).focus();
  page.once('dialog', (prompt) => prompt.dismiss());
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeVisible();
  await expect(input(page)).toBeFocused();
  page.once('dialog', (prompt) => prompt.accept());
  await button(page, 'Cancel').press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await trigger.press('Enter');
  await input(page).fill('Vanilla Bean');
  await save(page).press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(button(page, 'Vanilla Bean')).toBeFocused();

  const add = button(page, 'Add flavor');
  await add.press('Enter');
  await input(page).fill('Coconut');
  await save(page).press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(add).toBeFocused();
});

test('I · save restores focus to search when the invoking flavor is filtered out', async ({
  shop,
  page,
  alice,
}) => {
  await manage(page, shop, alice);
  const search = page.getByRole('searchbox');
  await search.fill('Vanilla');
  await button(page, 'Vanilla').press('Enter');
  await input(page).fill('Bean');
  await save(page).press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(button(page, 'Vanilla')).toHaveCount(0);
  await expect(search).toBeFocused();
  await expect(search).toBeInViewport();

  await search.clear();
  await page.getByLabel('Filter by category').selectOption('classic');
  await button(page, 'Bean').press('Enter');
  await dialog(page).getByLabel('Category').selectOption('seasonal');
  await save(page).press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(button(page, 'Bean')).toHaveCount(0);
  await expect(search).toBeFocused();
  await expect(search).toBeInViewport();
});

async function focus(control: Locator) {
  await expect(control).toBeFocused();
  await expect(control).toBeInViewport();
  await expect(control).toHaveCSS('outline-style', 'solid');
  await expect(control).toHaveCSS('outline-width', '3px');
}

for (const [width, height] of [
  [1280, 800],
  [375, 740],
  [740, 375],
]) {
  test.describe(width + 'x' + height, () => {
    test.use({ viewport: { width, height } });
    test('I/C · responsive menu, search, filter, keyboard, scrolling and focus', async ({
      shop,
      page,
      alice,
    }) => {
      await customer(page, shop);
      await capture(page, 'customer');
      await button(page, 'Classic').press('Tab');
      await focus(button(page, 'Seasonal'));
      await page.keyboard.press('Enter');
      await expect(page.getByText('Gingerbread')).toBeVisible();

      await manage(page, shop, alice);
      await expect(button(page, longName)).toBeVisible();
      await expect(button(page, 'Mint')).toContainText('Hidden');
      await expect(button(page, 'Mocha')).toContainText('Out of stock');
      await capture(page, 'employee');
      const search = page.getByRole('searchbox');
      await search.fill('NgEr');
      await expect(button(page, 'Gingerbread')).toBeVisible();
      await expect(button(page, 'Vanilla')).toHaveCount(0);
      await search.press('Tab');
      await focus(button(page, 'Add flavor'));
      await page.keyboard.press('Tab');
      const filter = page.getByLabel('Filter by category');
      await focus(filter);
      await filter.selectOption('classic');
      await expect(page.getByText('No matching flavors.')).toBeVisible();
      await search.clear();
      await expect(button(page, 'Gingerbread')).toHaveCount(0);
      await expect(button(page, 'Vanilla')).toBeVisible();
      await filter.press('Tab');
      await focus(button(page, 'Vanilla'));
      await page.keyboard.press('Enter');
      const editor = dialog(page);
      await expect(editor).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('radio', { name: 'Available' })).toBeFocused();
      await capture(page, 'editor');
      await page.keyboard.press('ArrowRight');
      await expect(page.getByRole('radio', { name: 'Out of stock' })).toBeChecked();
      await page.keyboard.press('Tab');
      await focus(input(page));
      for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
      await focus(save(page));
      await expect(save(page)).toBeInViewport({ ratio: 1 });
      if (height === 375) expect(await editor.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    });
    test('I · Escape restores keyboard focus to the invoking flavor', async ({
      shop,
      page,
      alice,
    }) => {
      await manage(page, shop, alice);
      await page.getByLabel('Filter by category').press('Tab');
      const trigger = button(page, 'Vanilla');
      await focus(trigger);
      await page.keyboard.press('Enter');
      await expect(page.getByRole('radio', { name: 'Available' })).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await save(page).focus();
      page.once('dialog', (prompt) => prompt.accept());
      await page.keyboard.press('Escape');
      await expect(dialog(page)).toHaveCount(0);
      await expect.soft(trigger).toBeFocused({ timeout: 2000 });
      await test.info().attach('Focus after Escape', {
        body: await page.evaluate(() => document.activeElement?.tagName || 'none'),
        contentType: 'text/plain',
      });
    });
  });
}
