import type { Page } from '@playwright/test';
import { test, expect, DRAFTS_URL, DRAFT_PROJECT } from './fixtures';

const PAGES = [
  { name: 'home', url: '/' },
  { name: 'home with photos', url: `${DRAFTS_URL}/` },
  { name: 'photography', url: `${DRAFTS_URL}/photography/` },
  { name: 'photo project', url: DRAFT_PROJECT },
  { name: 'work', url: '/work/' },
  { name: 'project page', url: '/work/daily-tables/' },
  { name: '404', url: '/missing-page' },
];

/** Every heading on the page in document order, with its level, text and rendered size. */
function headings(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')].map((h) => ({
      level: Number(h.tagName[1]),
      text: h.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      size: parseFloat(getComputedStyle(h).fontSize),
      hidden: !!h.closest('.visually-hidden') || h.classList.contains('visually-hidden'),
    })),
  );
}

for (const { name, url } of PAGES) {
  test.describe(`${name}`, () => {
    test('headings go in order from H1 to H4 without skipping a level', async ({ page }) => {
      await page.goto(url);
      const list = await headings(page);
      const outline = list.map((h) => `${'  '.repeat(h.level - 1)}h${h.level} ${h.text}`).join('\n');

      expect(list.filter((h) => h.level === 1), `exactly one h1\n${outline}`).toHaveLength(1);
      expect(list[0].level, `the first heading is the h1\n${outline}`).toBe(1);
      for (const h of list) {
        expect(h.text, `empty heading\n${outline}`).not.toBe('');
        expect(h.level, `deeper than h4\n${outline}`).toBeLessThanOrEqual(4);
      }
      for (let i = 1; i < list.length; i++) {
        expect(list[i].level - list[i - 1].level, `"${list[i].text}" skips a level\n${outline}`).toBeLessThanOrEqual(1);
      }
    });

    test('heading sizes follow their level (an h2 is never bigger than the h1, and so on)', async ({ page }) => {
      await page.goto(url);
      const shown = (await headings(page)).filter((h) => !h.hidden);
      for (let level = 2; level <= 4; level++) {
        const parents = shown.filter((h) => h.level === level - 1);
        const children = shown.filter((h) => h.level === level);
        if (!parents.length || !children.length) continue;
        const smallestParent = Math.min(...parents.map((h) => h.size));
        for (const h of children) {
          expect(h.size, `h${level} "${h.text}" is bigger than an h${level - 1}`).toBeLessThanOrEqual(smallestParent);
        }
      }
    });

    test('has one header, one main and one footer landmark', async ({ page }) => {
      await page.goto(url);
      await expect(page.getByRole('banner')).toHaveCount(1);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('contentinfo')).toHaveCount(1);
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1);
    });

    test('images have a width and height so the page does not jump while loading', async ({ page }) => {
      await page.goto(url);
      const missing = await page.evaluate(() =>
        [...document.images].filter((img) => !img.getAttribute('width') || !img.getAttribute('height')).map((img) => img.src),
      );
      expect(missing).toEqual([]);
    });
  });
}

for (const { name, url } of PAGES.filter((p) => p.name !== '404')) {
  test(`${name} has a search-friendly title, description and structured data`, async ({ page }) => {
    await page.goto(url);
    const title = await page.title();
    expect(title.length, `title "${title}"`).toBeLessThanOrEqual(60);
    const description = (await page.locator('meta[name="description"]').getAttribute('content'))!;
    expect(description.length, `description "${description}"`).toBeGreaterThanOrEqual(50);
    expect(description.length, `description "${description}"`).toBeLessThanOrEqual(160);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https:\/\/www\.brianvoit\.com\/.*\/$|^https:\/\/www\.brianvoit\.com\/$/);
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'Brian Voit');

    const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(scripts).toHaveLength(1);
    const data = JSON.parse(scripts[0]);
    const types = data['@graph'].map((n: { '@type': string }) => n['@type']);
    expect(types).toContain('Person');
    expect(types).toContain('WebSite');
  });
}

test('photo project pages have breadcrumbs and gallery data for search results', async ({ page }) => {
  await page.goto(DRAFT_PROJECT);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const byType = Object.fromEntries(data['@graph'].map((n: { '@type': string }) => [n['@type'], n]));
  expect(byType.BreadcrumbList.itemListElement.map((i: { name: string }) => i.name)).toEqual([
    'Home',
    'Photography',
    'Example Project',
  ]);
  expect(byType.ImageGallery.image).toHaveLength(8);
  expect(byType.ImageGallery.image[0].contentUrl).toMatch(/^https:\/\/www\.brianvoit\.com\//);
});

test('the 404 page is kept out of search results and has no structured data', async ({ page }) => {
  await page.goto('/missing-page');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
});

test('links inside the site use one URL form (with the trailing slash)', async ({ page }) => {
  for (const url of [`${DRAFTS_URL}/`, DRAFT_PROJECT]) {
    await page.goto(url);
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')]
        .map((a) => a.getAttribute('href')!)
        .filter((href) => {
          const path = href.split('#')[0];
          return path !== '' && !path.endsWith('/') && !/\.[a-z0-9]+$/i.test(path);
        }),
    );
    expect(bad, `links on ${url}`).toEqual([]);
  }
});

test('the home page lists its projects as unranked apps for search engines', async ({ page }) => {
  await page.goto('/');
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const list = data['@graph'].find((n: { '@type': string }) => n['@type'] === 'ItemList');
  expect(list.itemListOrder).toBe('https://schema.org/ItemListUnordered');
  expect(list.itemListElement.length).toBeGreaterThan(0);
  for (const { item } of list.itemListElement) {
    expect(item['@type']).toBe('SoftwareApplication');
    expect(item['@id']).toMatch(/^https:\/\/www\.brianvoit\.com\/work\/[a-z0-9-]+\/#app$/);
    expect(item.applicationCategory).toMatch(/Application$/);
    expect(item.operatingSystem, `${item.name} needs a platform`).toBeTruthy();
  }
});
