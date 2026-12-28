import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ErrorState } from '../../src/components/ErrorState';
import { copy, words } from '../../src/lib/copy';

// The sizes UstaWork's product QA measures at: a phone and a desktop.
const VIEWPORTS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

async function noSeriousViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** The page clips what sticks out, so its scroll width says nothing: measure the elements. */
async function nothingSticksOut(page: Page) {
  const wide = await page.locator('main *').evaluateAll((elements) =>
    elements
      .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
      .map((element) => `${element.tagName.toLowerCase()}.${element.getAttribute('class') ?? ''}`),
  );
  expect(wide).toEqual([]);
}

for (const viewport of VIEWPORTS) {
  test.describe(`accessibility on a ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('the home page in both languages', async ({ page }) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      for (const lang of ['en', 'tr'] as const) {
        await page.getByRole('button', { name: lang.toUpperCase(), exact: true }).click();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.getByRole('heading', { level: 1 })).toContainText(words[lang].home.titleAccent);
        await noSeriousViolation(page);
        await nothingSticksOut(page);
      }
    });

    test('the not-found page', async ({ page }) => {
      const response = await page.goto('/a-page-that-does-not-exist');
      expect(response?.status()).toBe(404);
      await noSeriousViolation(page);
    });

    test('the error state', async ({ page }) => {
      // The error state, as error.tsx shows it, inside the real layout and
      // styles: a page that fails cannot be called up on purpose. Wait for
      // networkidle so client hydration finishes before replacing <main>.
      await page.goto('/', { waitUntil: 'networkidle' });
      const markup = renderToStaticMarkup(createElement(ErrorState, { onRetry: () => {} }));
      await page.evaluate((html) => {
        const main = document.querySelector('main');
        if (main) main.innerHTML = html;
      }, markup);
      await expect(page.getByRole('alert', { name: copy.error.title })).toBeVisible();
      await noSeriousViolation(page);
    });
  });
}
