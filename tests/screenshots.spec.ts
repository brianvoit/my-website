import { test, loadAllImages, DRAFTS_URL, DRAFT_PROJECT } from './fixtures';

// Full-page screenshots at every screen size, in light and dark, for eyeballing.
// Run with `npm run test:screens`; images land in test-results/screens/.
test.skip(!process.env.SCREENS, 'set SCREENS=1 (npm run test:screens) to capture screenshots');

const PAGES = [
  { name: 'home', url: `${DRAFTS_URL}/` },
  { name: 'photography', url: `${DRAFTS_URL}/photography/` },
  { name: 'project', url: DRAFT_PROJECT },
  { name: 'work', url: `${DRAFTS_URL}/work/` },
  { name: 'work-project', url: `${DRAFTS_URL}/work/daily-tables/` },
];

for (const scheme of ['light', 'dark'] as const) {
  for (const { name, url } of PAGES) {
    test(`screenshot ${name} ${scheme}`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(url);
      await loadAllImages(page);
      await page.screenshot({
        path: `test-results/screens/${testInfo.project.name}/${name}-${scheme}.png`,
        fullPage: true,
      });
    });
  }
}
