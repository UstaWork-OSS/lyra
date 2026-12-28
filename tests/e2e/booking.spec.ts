import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { bookWords } from '../../src/app/book/copy';
import { manageWords } from '../../src/app/manage/copy';
import { words } from '../../src/lib/copy';

const book = bookWords.en;
const manage = manageWords.en;

async function pageIsSound(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  const wide = await page
    .locator('main *')
    .evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.outerHTML.slice(0, 120)));
  expect(wide).toEqual([]);
}

/** Books the first service on a day well before the cutoff; gives the code. */
async function bookVisit(page: Page, email: string): Promise<string> {
  const main = page.locator('main');
  const next = main.getByRole('button', { name: book.continue, exact: true });
  await page.goto('/book');
  await main.locator('.book-opt').first().click();
  await next.click();
  await expect(main.getByRole('heading', { name: book.specialistTitle })).toBeFocused();
  await next.click();
  await main.getByRole('button', { name: words.en.ui.nextMonth }).click();
  await main.locator('.cal-day:not([disabled])').last().click();
  await main.locator('.slot').first().click();
  await pageIsSound(page);
  await next.click();
  await main.locator('[name=name]').fill('Test Client');
  await main.locator('[name=email]').fill(email);
  await main.locator('[name=phone]').fill('+90 212 000 00 00');
  await next.click();
  await main.getByRole('button', { name: book.confirm }).click();
  await expect(main.getByRole('heading', { name: book.doneTitle })).toBeFocused();
  await pageIsSound(page);
  return main.locator('.book-code').innerText();
}

for (const viewport of [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
]) {
  test.describe(`at ${viewport.width}px`, () => {
    test.use({ viewport });

    test('a client books, then moves and cancels the visit', async ({ page }) => {
      const main = page.locator('main');
      const code = await bookVisit(page, `${randomUUID()}@example.com`);
      await main.getByRole('link', { name: book.open }).click();
      await expect(main.locator('header')).toContainText(code);

      await main.getByRole('button', { name: manage.move, exact: true }).click();
      await main.locator('.slot').last().click();
      await pageIsSound(page);
      await main.getByRole('button', { name: manage.useTime }).click();
      await page.getByRole('dialog').getByRole('button', { name: manage.move, exact: true }).click();
      await expect(main.getByText(manage.moved)).toBeVisible();

      await main.getByRole('button', { name: manage.cancel, exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: manage.cancel, exact: true }).click();
      await expect(main.getByText(manage.cancelled)).toBeVisible();
      await expect(main.getByRole('button', { name: manage.move, exact: true })).toHaveCount(0);
      await pageIsSound(page);
    });

    test('the code and email open the booking, a wrong pair does not', async ({ page }) => {
      const main = page.locator('main');
      const email = `${randomUUID()}@example.com`;
      const code = await bookVisit(page, email);
      await page.goto('/manage');
      await main.locator('[name=code]').fill(code);
      await main.locator('[name=email]').fill('someone-else@example.com');
      await main.getByRole('button', { name: manage.find }).click();
      await expect(main.getByRole('alert')).toHaveText(manage.noMatch);
      await pageIsSound(page);
      await main.locator('[name=email]').fill(email);
      await main.getByRole('button', { name: manage.find }).click();
      await expect(main.locator('header')).toContainText(code);
      expect(new URL(page.url()).hash.length).toBeGreaterThan(20);
      await page.locator('.site-nav').getByRole('link', { name: words.en.nav.manage }).click();
      await expect(main.locator('[name=code]')).toHaveValue('');
    });
  });
}
