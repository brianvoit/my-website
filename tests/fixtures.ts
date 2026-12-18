import { test as base, expect, type Page } from '@playwright/test';

export const DRAFTS_URL = 'http://localhost:4323';

/** Pages every visitor can reach on the production build. */
export const PROD_PAGES = [
  { path: '/', name: 'home' },
  { path: '/photography/', name: 'photography' },
  { path: '/work/', name: 'work' },
] as const;

/** A draft photo project, only built into the drafts server. */
export const DRAFT_PROJECT = `${DRAFTS_URL}/photography/example-one/`;

/**
 * `test` with a guard that fails any test whose page logs a console error,
 * throws an uncaught exception, or fails to load one of the site's own files.
 */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (msg) => {
        // Failed loads are reported (with their URL) by the response listener below.
        if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource')) {
          errors.push(`console: ${msg.text()}`);
        }
      });
      page.on('pageerror', (err) => errors.push(`exception: ${err.message}`));
      page.on('response', (res) => {
        const url = new URL(res.url());
        // The site's own files, and its photos (served from R2 at photos.brianvoit.com).
        const isOwn = url.hostname === 'localhost' || url.hostname === 'photos.brianvoit.com';
        // The 404 page itself is expected to return 404.
        if (isOwn && res.status() >= 400 && res.request().resourceType() !== 'document') {
          errors.push(`${res.status()} ${res.url()}`);
        }
      });
      await use(errors);
      expect(errors, 'page errors or failed requests').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** On phones the menu is folded behind a Menu button: open it. Does nothing on wider screens. */
export async function openMenu(page: Page) {
  const button = page.getByRole('button', { name: 'Menu' });
  if ((await button.isVisible()) && (await button.getAttribute('aria-expanded')) !== 'true') {
    await button.click();
  }
}

/** Load every lazy image by scrolling through the page, then return to the top. */
export async function loadAllImages(page: Page) {
  await page.evaluate(async () => {
    // Safari sometimes skips a lazy image during a fast scroll, so ask for every image directly too.
    for (const img of document.images) img.loading = 'eager';
    for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight / 2) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(() =>
    [...document.images].every((img) => img.complete && img.naturalWidth > 0),
  );
}
