import { test, expect, openMenu, PROD_PAGES } from './fixtures';

for (const { path, name } of PROD_PAGES) {
  test.describe(`${name} header`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(path);
    });

    test('has every menu link, all visible', async ({ page }) => {
      await openMenu(page);
      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByRole('link', { name: 'Work' })).toHaveAttribute('href', '/work/');
      await expect(nav.getByRole('link', { name: 'Photos' })).toHaveAttribute('href', '/photography/');
      await expect(nav.getByRole('link', { name: 'Hire me' })).toHaveAttribute('href', '#contact');
      for (const link of await nav.getByRole('link').all()) {
        await expect(link).toBeInViewport();
      }
    });

    test('Opinions opens BitterSunshine.com in a new tab', async ({ page }) => {
      await openMenu(page);
      const opinions = page.getByRole('link', { name: /Opinions/ });
      await expect(opinions).toHaveAttribute('href', 'https://bittersunshine.com');
      await expect(opinions).toHaveAttribute('target', '_blank');
      await expect(opinions).toHaveAttribute('rel', /noopener/);
    });

    test('Hire me jumps to the contact block', async ({ page }) => {
      await openMenu(page);
      await page.getByRole('link', { name: 'Hire me' }).click();
      await expect(page).toHaveURL(/#contact$/);
      await expect(page.getByRole('heading', { name: 'Say hi!' })).toBeInViewport();
    });

    test('the bv. logo goes home', async ({ page }) => {
      await expect(page.getByRole('link', { name: 'bv. Brian Voit, home' })).toHaveAttribute('href', '/');
    });
  });
}

test.describe('contact block', () => {
  test('Email me and GitHub buttons point to the right places', async ({ page }) => {
    await page.goto('/');
    const contact = page.locator('#contact');
    await expect(contact.getByRole('link', { name: 'Email me' })).toHaveAttribute(
      'href',
      'mailto:contact@brianvoit.com',
    );
    await expect(contact.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/brianvoit',
    );
  });

  test('is on every page', async ({ page }) => {
    for (const { path } of [{ path: '/' }, { path: '/photography/' }, { path: '/nope' }]) {
      await page.goto(path);
      await expect(page.locator('#contact')).toHaveCount(1);
    }
  });
});

test('Work link opens the list of all projects', async ({ page }) => {
  await page.goto('/photography/');
  await openMenu(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Work' }).click();
  await expect(page).toHaveURL(/\/work\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All Work');
});
