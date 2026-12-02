import { test, expect, PROD_PAGES } from './fixtures';

test.describe('pages load', () => {
  for (const { path, name } of PROD_PAGES) {
    test(`${name} loads with a title and description`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page).toHaveTitle(/Brian Voit/);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{40,}/);
      await expect(page.locator('h1')).toHaveCount(1);
    });
  }

  test('unknown URLs show the 404 page', async ({ page }) => {
    const res = await page.goto('/this-page-does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page).toHaveTitle('Page Not Found · Brian Voit');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Misdeal.');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /See the latest work/ })).toHaveAttribute('href', '/work/');
    await page.getByRole('link', { name: /Back home/ }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('each page has its own title tag', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Brian Voit · Small, Useful Tools & Games from Minnesota');
    await page.goto('/photography/');
    await expect(page).toHaveTitle('Photography by Brian Voit · Minnesota');
    await page.goto('/work/');
    await expect(page).toHaveTitle('Work by Brian Voit · Tools, Apps & Games');
    await page.goto('/work/daily-tables/');
    await expect(page).toHaveTitle('Daily Tables · Web app by Brian Voit');
  });
});

test.describe('search engines', () => {
  test('canonical URLs use www.brianvoit.com', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.brianvoit.com/');
    await page.goto('/photography/');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://www.brianvoit.com/photography/',
    );
  });

  test('robots.txt points to the sitemap', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.ok()).toBeTruthy();
    expect(await res.text()).toContain('Sitemap: https://www.brianvoit.com/sitemap-index.xml');
  });

  test('sitemap lists public pages and no drafts', async ({ request }) => {
    const index = await request.get('/sitemap-index.xml');
    expect(index.ok()).toBeTruthy();
    const sitemap = await (await request.get('/sitemap-0.xml')).text();
    expect(sitemap).toContain('<loc>https://www.brianvoit.com/</loc>');
    expect(sitemap).toContain('<loc>https://www.brianvoit.com/photography/</loc>');
    expect(sitemap).toContain('<loc>https://www.brianvoit.com/work/</loc>');
    expect(sitemap).toContain('<loc>https://www.brianvoit.com/work/daily-tables/</loc>');
    expect(sitemap).not.toContain('example-');
    expect(sitemap).not.toContain('brianvoit.com/404');
  });

  test('pages have a favicon and social preview tags', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /^Brian Voit · /);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://www.brianvoit.com/');
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    const icon = await page.locator('link[rel="icon"]').getAttribute('href');
    expect((await request.get(icon!)).ok()).toBeTruthy();

    // The share image is set as www.brianvoit.com/og.png; check the file is in the build.
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(og).toBe('https://www.brianvoit.com/og.png');
    const image = await request.get(new URL(og!).pathname);
    expect(image.ok()).toBeTruthy();
    expect(image.headers()['content-type']).toContain('image/png');
  });
});
