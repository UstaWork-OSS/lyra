import { expect, test } from '@playwright/test';
import { adminWords } from '../../src/app/(studio)/admin/copy';

for (const path of ['/admin', '/dashboard']) {
  test(`${path} asks a signed-out visitor to sign in and shows nothing of itself`, async ({ page, request }) => {
    const body = await (await request.get(path, { maxRedirects: 0 })).text();
    expect(body).not.toContain(adminWords.en.lead.split('{')[0]);
    expect(body).not.toContain('role="tablist"');

    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/signin\\?next=${encodeURIComponent(path)}$`));
  });
}
