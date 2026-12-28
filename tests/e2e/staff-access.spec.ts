import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { accessWords } from '../../src/app/signin/copy';
import { words } from '../../src/lib/copy';

const VIEWPORTS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

const t = accessWords.en;

/** Whether the studio has an administrator yet depends on the database, so these tests say it themselves. */
async function setupNeeded(page: Page, needed: boolean) {
  await page.route('**/api/auth/setup', (route) => route.fulfill({ json: { setupNeeded: needed } }));
}

/** Whether reset links go out by email depends on the saved mail account. */
async function resetByEmail(page: Page, byEmail: boolean) {
  await page.route('**/api/auth/reset', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { byEmail } }) : route.fulfill({ status: 204 }),
  );
}

async function looksRight(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical');
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
  const wide = await page
    .locator('main *')
    .evaluateAll((all) => all.filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1).length);
  expect(wide).toBe(0);
}

for (const { name, width, height } of VIEWPORTS) {
  test.describe(`staff access on a ${name}`, () => {
    test.use({ viewport: { width, height } });

    test('sign-in names empty fields and sends a reset link', async ({ page }) => {
      await setupNeeded(page, false);
      await resetByEmail(page, true);
      await page.goto('/signin');
      await page.getByRole('button', { name: t.signIn.submit, exact: true }).click();
      await expect(page.getByText(words.en.fieldErrors.required)).toHaveCount(2);
      await expect(page.getByLabel(t.fields.email)).toBeFocused();
      await looksRight(page);
      await page.getByRole('button', { name: t.signIn.forgot }).click();
      await expect(page.getByRole('heading', { level: 1, name: t.forgot.title })).toBeFocused();
      await page.getByRole('button', { name: t.forgot.submit }).click();
      await expect(page.getByText(words.en.fieldErrors.required)).toBeVisible();
      await page.getByLabel(t.fields.email).fill('deniz@studio.example');
      await page.getByRole('button', { name: t.forgot.submit }).click();
      await expect(page.getByRole('status').filter({ hasText: t.forgot.sent })).toContainText('deniz@studio.example');
      await looksRight(page);
      await page.getByRole('button', { name: t.forgot.back }).click();
      await expect(page.getByRole('heading', { level: 1, name: t.signIn.title })).toBeFocused();
    });

    test('a forgotten password leads to an administrator while no email is sent', async ({ page }) => {
      await setupNeeded(page, false);
      await resetByEmail(page, false);
      await page.goto('/signin');
      await page.getByRole('button', { name: t.signIn.forgot }).click();
      await expect(page.getByText(t.forgot.body)).toBeVisible();
      await expect(page.getByRole('button', { name: t.forgot.submit })).toHaveCount(0);
      await looksRight(page);
    });

    test('sign-in leads to the setup while there is no administrator', async ({ page }) => {
      await setupNeeded(page, true);
      await page.goto('/signin');
      await expect(page).toHaveURL(/\/setup$/);
      await expect(page.getByRole('button', { name: t.setup.submit })).toBeVisible();
      await looksRight(page);
    });

    test('the setup is closed once there is an administrator', async ({ page }) => {
      await setupNeeded(page, false);
      await page.goto('/setup');
      await expect(page.getByText(t.setup.done)).toBeVisible();
      await expect(page.getByLabel(t.fields.name)).toHaveCount(0);
      await looksRight(page);
    });

    test('an invitation needs its token and a long enough password', async ({ page }) => {
      await page.goto('/invite');
      await expect(page.getByRole('heading', { level: 1, name: t.invite.bad })).toBeVisible();
      await looksRight(page);
      await page.goto('/signin');
      await page.goto('/invite#sample');
      await page.getByLabel(t.fields.chosen).fill('short');
      await page.getByRole('button', { name: t.invite.submit }).click();
      await expect(page.getByText(words.en.fieldErrors.too_short)).toBeVisible();
      await looksRight(page);
    });
  });
}

for (const path of ['/schedule', '/availability?staff=7']) {
  test(`${path} asks a signed-out person to sign in and remembers the page`, async ({ page }) => {
    await setupNeeded(page, false);
    await page.goto(path);
    await page.waitForURL((url) => url.pathname === '/signin');
    expect(new URL(page.url()).searchParams.get('next')).toBe(path);
  });
}
