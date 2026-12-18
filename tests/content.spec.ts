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

  test('Latest Work lists the first four projects with working links', async ({ page }) => {
    const work = page.locator('#work');
    await expect(work.getByRole('heading', { name: 'Latest Work' })).toBeVisible();
    const items = work.locator('.projects > li');
    await expect(items).toHaveCount(4);
    // Each tile: the name opens the project's page, the button goes straight to the app.
    await expect(items.nth(0).getByRole('link', { name: 'Daily Tables' })).toHaveAttribute('href', '/work/daily-tables/');
    await expect(items.nth(0).locator('.project-cta')).toHaveAttribute('href', 'https://dailytables.com');
    await expect(items.nth(0)).toContainText('Web app');
    await expect(items.nth(0)).toContainText("Play today's hand");
    for (const item of await items.all()) {
      await expect(item.locator('.project-link')).toHaveAttribute('href', /^\/work\/[a-z0-9-]+\/$/);
      // A project with nothing to try yet (no links) has no button.
      for (const cta of await item.locator('.project-cta').all()) await expect(cta).toHaveAttribute('href', /^https:\/\//);
    }
    await expect(work.getByText('Side projects, shipped.')).toBeVisible();
    await expect(work.getByRole('link', { name: /All work/ })).toHaveAttribute('href', '/work/');
    await expect(work.getByRole('link', { name: /More on GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/brianvoit?tab=repositories',
    );
  });

  test('Say hi! has the contact line', async ({ page }) => {
    await expect(page.locator('#contact')).toContainText('I read everything.');
  });

  test('empty config fields stay hidden, filled ones show', async ({ page }) => {
    // openTo is blank in site.config.ts, so its pill must not render.
    await expect(page.getByText(/^open to/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/brianvoit/');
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
