import { test, expect } from './fixtures';

test.describe('home page content', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('hero shows the name and intro', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Brian\s*Voit\./);
    // Read aloud and indexed as "Brian Voit." even though it is drawn on two lines.
    await expect(page.getByRole('heading', { level: 1, name: 'Brian Voit.', exact: true })).toHaveCount(1);
    await expect(page.getByText("I'm a digital marketer who builds the tools")).toBeVisible();
  });

  test('Latest Work lists the three projects with working links', async ({ page }) => {
    const work = page.locator('#work');
    await expect(work.getByRole('heading', { name: 'Latest Work' })).toBeVisible();
    const items = work.locator('.projects > li');
    await expect(items).toHaveCount(3);
    await expect(items.nth(0).getByRole('link')).toHaveAttribute('href', 'https://run-out-xi.vercel.app');
    await expect(items.nth(1).getByRole('link')).toHaveAttribute('href', 'https://github.com/brianvoit/SEO-Plugin');
    await expect(items.nth(2).getByRole('link')).toHaveAttribute('href', 'https://github.com/brianvoit/match-duel');
    await expect(items.nth(0)).toContainText('Web app');
    await expect(items.nth(0)).toContainText("Play today's hand");
    await expect(items.nth(1)).toContainText('Firefox extension');
    await expect(items.nth(1)).toContainText('View source');
    await expect(work.getByText('Side projects, shipped.')).toBeVisible();
    await expect(work.getByRole('link', { name: /More on GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/brianvoit?tab=repositories',
    );
  });

  test('Say hi! has the contact line', async ({ page }) => {
    await expect(page.locator('#contact')).toContainText('I read everything.');
  });

  test('empty config fields stay hidden', async ({ page }) => {
    // openTo and linkedin are blank in site.config.ts, so their pill and button must not render.
    await expect(page.getByText(/^open to/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'LinkedIn' })).toHaveCount(0);
  });
});

test.describe('photography on the live build', () => {
  test('draft example projects are hidden', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.locator('#photos .photo-card')).toHaveCount(0);
    await expect(page.locator('#photos')).toContainText('The first project is coming soon.');

    await page.goto('/photography/');
    await expect(page.locator('.photo-card')).toHaveCount(0);
    await expect(page.getByText('The first project is still being edited. Check back soon.')).toBeVisible();

    const draft = await request.get('/photography/example-one/');
    expect(draft.status()).toBe(404);
  });
});
