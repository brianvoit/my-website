import { test, expect, loadAllImages, openMenu, DRAFTS_URL, DRAFT_PROJECT } from './fixtures';

// These run against the drafts build, which includes the three example projects.
test.describe('photography (with example projects)', () => {
  test('home shows the newest three projects, newest marked Latest', async ({ page }) => {
    await page.goto(`${DRAFTS_URL}/`);
    const cards = page.locator('#photos .photo-card');
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText('Example Project');
    await expect(cards.first()).toContainText('Latest');
    await expect(cards.first()).toContainText('8 photos');
    await expect(page.getByRole('link', { name: /See photography/ })).toHaveAttribute('href', '/photography/');
  });

  test('photography page lists every project, newest first', async ({ page }) => {
    await page.goto(`${DRAFTS_URL}/photography/`);
    const titles = page.locator('.photo-card .title');
    await expect(titles).toHaveText(['Example Project', 'Second Example', 'Third Example']);
  });

  test('clicking a card opens its project page', async ({ page }) => {
    await page.goto(`${DRAFTS_URL}/photography/`);
    await page.locator('.photo-card', { hasText: 'Second Example' }).click();
    await expect(page).toHaveURL(/\/photography\/example-two\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Second Example');
  });

  test('project page shows title, tags, intro, lead photo and gallery', async ({ page }) => {
    await page.goto(DRAFT_PROJECT);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Example Project');
    await expect(page).toHaveTitle('Example Project · Photography · Brian Voit');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'Example Project: 8 photos from Minnesota, October 2026. A photo series by Brian Voit.',
    );
    await expect(page.locator('.tag')).toHaveText(['Minnesota', 'October 2026', '8 photos', 'Your camera']);
    await expect(page.locator('.intro')).toContainText('A few sentences about the project');
    await expect(page.locator('.lead img')).toHaveAttribute('alt', /cover photo/);
    await expect(page.locator('.gallery figure')).toHaveCount(7);
    await expect(page.locator('.gallery figcaption')).toHaveCount(2);
  });

  test('every photo loads and has alt text', async ({ page }) => {
    await page.goto(DRAFT_PROJECT);
    await loadAllImages(page);
    const images = page.locator('main img, .lead img, .gallery img');
    for (const img of await images.all()) {
      await expect(img).toHaveAttribute('alt', /\S/);
    }
  });

  test('Next project cycles through projects', async ({ page }) => {
    await page.goto(DRAFT_PROJECT);
    await page.getByRole('link', { name: /Next project/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Second Example');
    await page.getByRole('link', { name: /Next project/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Third Example');
    await page.getByRole('link', { name: /Next project/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Example Project');
  });

  test('All photography and All projects links go back to the list', async ({ page }) => {
    for (const name of [/All photography/, /All projects/]) {
      await page.goto(DRAFT_PROJECT);
      await page.getByRole('link', { name }).click();
      await expect(page).toHaveURL(/\/photography\/$/);
    }
  });

  test('Photos menu item is marked as the current section', async ({ page }) => {
    await page.goto(DRAFT_PROJECT);
    await openMenu(page);
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Photos' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
