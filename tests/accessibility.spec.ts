import AxeBuilder from '@axe-core/playwright';
import { test, expect, loadAllImages, DRAFTS_URL, DRAFT_PROJECT } from './fixtures';

// Automated WCAG 2.2 AA checks (colour contrast, labels, headings, alt text, ...)
// on every page, in light and dark mode, at every screen size.
const PAGES = [
  { name: 'home', url: '/' },
  { name: 'home with photos', url: `${DRAFTS_URL}/` },
  { name: 'photography', url: `${DRAFTS_URL}/photography/` },
  { name: 'photo project', url: DRAFT_PROJECT },
  { name: 'work', url: '/work/' },
  { name: 'project page', url: '/work/daily-tables/' },
  { name: '404', url: '/missing-page' },
];

for (const scheme of ['light', 'dark'] as const) {
  for (const { name, url } of PAGES) {
    test(`${name} has no accessibility violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(url);
      await loadAllImages(page);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        // The example photos are flat placeholder images with text drawn on them.
        .exclude('.gallery img')
        .exclude('.lead img')
        .exclude('.cover img')
        .analyze();
      const summary = results.violations.map(
        (v) => `${v.id}: ${v.help}\n    ${v.nodes.map((n) => n.target.join(' ')).slice(0, 5).join('\n    ')}`,
      );
      expect(summary).toEqual([]);
    });
  }
}

test('keyboard users can reach the menu first and see where focus is', async ({ page, browserName }) => {
  await page.goto('/');
  // Safari only tabs to links with Option held (its default setting).
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  const first = page.locator(':focus');
  await expect(first).toHaveAttribute('href', '/');
  await expect(first).toHaveCSS('outline-style', 'solid');
});
