import type { Page } from '@playwright/test';
import { test, expect, PROD_PAGES } from './fixtures';

// The header sticks to the top of every page. On phones (640px and narrower) its menu folds
// into a Menu button. Every test here runs at every screen size.

const isPhone = (page: Page) => page.viewportSize()!.width <= 640;
const bar = (page: Page) => page.locator('[data-site-bar]');

for (const { path, name } of [...PROD_PAGES, { path: '/work/daily-tables/', name: 'project page' }]) {
  test(`${name}: the header stays at the top while scrolling`, async ({ page }) => {
    await page.goto(path);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.getByRole('banner')).toBeInViewport();
    expect((await bar(page).boundingBox())!.y).toBe(0);
    await expect(page.getByRole('link', { name: 'bv. Brian Voit, home' })).toBeInViewport();
  });
}

test('on phones the menu folds into a Menu button; on wider screens it is always open', async ({ page }) => {
  await page.goto('/work/');
  const button = page.getByRole('button', { name: 'Menu' });
  const work = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Work' });
  if (!isPhone(page)) {
    await expect(button).toBeHidden();
    await expect(work).toBeVisible();
    return;
  }
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(work).toBeHidden();

  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(work).toBeInViewport();

  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
  await expect(work).toBeHidden();

  // Tapping outside closes it too.
  await button.click();
  await page.mouse.click(10, page.viewportSize()!.height - 10);
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});

test('choosing Hire me from the menu closes it and lands below the header', async ({ page }) => {
  await page.goto('/');
  if (isPhone(page)) await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Hire me' }).click();
  await expect(page).toHaveURL(/#contact$/);
  if (isPhone(page)) await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
  const heading = page.getByRole('heading', { name: 'Say hi!' });
  await expect(heading).toBeInViewport();
  // In-page links stop below the sticky header instead of hiding the heading under it.
  await expect.poll(async () => (await heading.boundingBox())!.y).toBeGreaterThanOrEqual((await bar(page).boundingBox())!.height);
});

test('home: the header is see-through over the hero, then solid once past it', async ({ page }) => {
  await page.goto('/');
  await expect(bar(page)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  // Scroll until the hero has gone up past the header.
  await page.evaluate(() => window.scrollBy(0, document.querySelector('[data-hero]')!.getBoundingClientRect().bottom));
  const pageColor = await page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor);
  await expect(bar(page)).toHaveCSS('background-color', pageColor);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the menu stays open, so every link is reachable', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
    for (const name of ['Work', 'Photos', 'Hire me']) {
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name })).toBeVisible();
    }
  });
});

for (const path of ['/', '/work/']) {
  test(`project names on ${path} fit on one line`, async ({ page }) => {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const problems = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.project-name')].flatMap((h) => {
        // Measure the text itself (the link around it is a box of its own).
        const range = document.createRange();
        range.selectNodeContents(h.querySelector('a')!);
        const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        const width = range.getBoundingClientRect().width;
        const name = h.textContent!.trim();
        return [
          ...(lines > 1 ? [`${name} wraps onto ${lines} lines`] : []),
          ...(width > h.clientWidth + 1 ? [`${name} is ${Math.round(width)}px in a ${h.clientWidth}px space`] : []),
        ];
      }),
    );
    expect(problems).toEqual([]);
  });
}
