import { test, expect } from './fixtures';

const colors = {
  light: { page: 'rgb(251, 244, 232)', hero: 'rgb(227, 169, 43)', name: 'rgb(43, 32, 27)' },
  dark: { page: 'rgb(31, 22, 18)', hero: 'rgb(43, 32, 27)', name: 'rgb(227, 169, 43)' },
} as const;

for (const scheme of ['light', 'dark'] as const) {
  test(`follows the system ${scheme} setting`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await expect(page.locator('body')).toHaveCSS('background-color', colors[scheme].page);
    await expect(page.locator('.hero')).toHaveCSS('background-color', colors[scheme].hero);
    await expect(page.locator('.hero-name')).toHaveCSS('color', colors[scheme].name);
  });
}

test('switches live when the system setting changes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', colors.light.page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('body')).toHaveCSS('background-color', colors.dark.page);
});

test('animations stop for people who prefer reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.bob')).toHaveCSS('animation-name', 'none');
});
