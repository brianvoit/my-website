import type { Page } from '@playwright/test';
import { test, expect, loadAllImages, DRAFTS_URL, DRAFT_PROJECT } from './fixtures';

// Every test here runs once per screen size in playwright.config.ts
// (320, 375, iPhone 13, 768, 1024, 1280 and 1920 px wide), in light and dark.
const PAGES = [
  { name: 'home', url: '/' },
  { name: 'home with photos', url: `${DRAFTS_URL}/` },
  { name: 'photography', url: `${DRAFTS_URL}/photography/` },
  { name: 'photo project', url: DRAFT_PROJECT },
  { name: 'work', url: '/work/' },
  { name: 'project page', url: '/work/daily-tables/' },
  { name: '404', url: '/missing-page' },
];

/** Elements whose text spills outside their own box (e.g. a word too wide for a narrow screen). */
async function overflowingText(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('h1, h2, p, a, li, span, figcaption')]
      .filter((el) => {
        const style = getComputedStyle(el);
        if (style.display === 'inline' || el.offsetParent === null) return false;
        if (el.closest('[aria-hidden="true"], .visually-hidden')) return false;
        return el.scrollWidth > el.clientWidth + 1;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className || '-'}: "${el.textContent?.trim().slice(0, 40)}"`),
  );
}

for (const scheme of ['light', 'dark'] as const) {
  for (const { name, url } of PAGES) {
    test(`${name} fits the screen (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(url);
      await loadAllImages(page);

      const width = page.viewportSize()!.width;

      // No sideways scrolling.
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, 'page is wider than the screen').toBeLessThanOrEqual(width);

      // No text spilling out of its box.
      expect(await overflowingText(page)).toEqual([]);

      // Every image stays on screen horizontally.
      const offscreen = await page.evaluate((w) =>
        [...document.images]
          .map((img) => img.getBoundingClientRect())
          .filter((r) => r.left < -1 || r.right > w + 1).length,
        width,
      );
      expect(offscreen, 'images extending off the side of the screen').toBe(0);
    });
  }
}

test('links are big enough to tap on touch screens', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'touch screens only');
  for (const url of ['/', DRAFT_PROJECT, '/work/', '/work/marketing-inspector/']) {
    await page.goto(url);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('a[href], button')]
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ text: el.textContent?.trim().slice(0, 30), box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.height < 44 || box.width < 44)
        .map(({ text, box }) => `"${text}" ${Math.round(box.width)}x${Math.round(box.height)}`),
    );
    expect(small, `tap targets under 44px on ${url}`).toEqual([]);
  }
});

test('home photo cards sit side by side on wide screens and stack on narrow ones', async ({ page }) => {
  await page.goto(`${DRAFTS_URL}/`);
  const width = page.viewportSize()!.width;
  const main = (await page.locator('.photo-main').boundingBox())!;
  const side = (await page.locator('.photo-side').boundingBox())!;
  if (width >= 1024) {
    expect(side.x, 'side column should be to the right').toBeGreaterThan(main.x + main.width - 1);
  } else if (width < 900) {
    expect(side.y, 'side column should be below').toBeGreaterThan(main.y + main.height - 1);
  }
});

test('project gallery uses 1, 2 or 3 columns depending on width', async ({ page }) => {
  await page.goto(DRAFT_PROJECT);
  const width = page.viewportSize()!.width;
  const columns = await page.evaluate(
    () => new Set([...document.querySelectorAll('.gallery figure')].map((f) => Math.round(f.getBoundingClientRect().left))).size,
  );
  const expected = width < 700 ? 1 : width < 1000 ? 2 : 3;
  expect(columns).toBe(expected);
});

test('Latest Work tiles keep the number, text and button inside the tile', async ({ page }) => {
  await page.goto('/');
  for (const tile of await page.locator('.project').all()) {
    const box = (await tile.boundingBox())!;
    for (const part of ['.num', '.project-name', '.project-cta']) {
      if (!(await tile.locator(part).count())) continue; // a project with nothing to try yet has no button
      const b = (await tile.locator(part).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(box.x - 1);
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 1);
    }
  }
});

test('Latest Work buttons line up with the project text below desktop width', async ({ page }) => {
  await page.goto('/');
  const width = page.viewportSize()!.width;
  for (const tile of await page.locator('.project').all()) {
    if (!(await tile.locator('.project-cta').count())) continue; // no button yet
    const body = (await tile.locator('.project-body').boundingBox())!;
    const cta = (await tile.locator('.project-cta').boundingBox())!;
    if (width > 900) {
      expect(cta.x, 'button sits to the right of the text').toBeGreaterThan(body.x + body.width - 1);
    } else {
      expect(Math.abs(cta.x - body.x), 'button is left-aligned with the text').toBeLessThanOrEqual(1);
      expect(cta.y).toBeGreaterThan(body.y + body.height - 1);
    }
  }
});

test('hero name stays readable: big on desktop, not overflowing on phones', async ({ page }) => {
  await page.goto('/');
  const width = page.viewportSize()!.width;
  const size = parseFloat(await page.locator('.hero-name').evaluate((el) => getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(width < 500 ? 64 : 140);
});
