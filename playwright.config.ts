import { defineConfig, devices } from '@playwright/test';

// Two local servers:
//   4322: the production build (what visitors get; draft photo projects hidden)
//   4323: a build with draft photo projects included, so photo pages can be tested
export const PROD_URL = 'http://localhost:4322';
export const DRAFTS_URL = 'http://localhost:4323';

const desktopChrome = devices['Desktop Chrome'];

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: PROD_URL,
    trace: 'retain-on-failure',
  },

  // One project per screen size. Every test runs at every size.
  projects: [
    { name: 'mobile-small', use: { ...desktopChrome, viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true } },
    { name: 'mobile', use: { ...desktopChrome, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'mobile-safari', use: { ...devices['iPhone 13'] } },
    { name: 'tablet', use: { ...desktopChrome, viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: 'tablet-landscape', use: { ...desktopChrome, viewport: { width: 1024, height: 768 }, hasTouch: true } },
    { name: 'desktop', use: { ...desktopChrome, viewport: { width: 1280, height: 800 } } },
    { name: 'desktop-wide', use: { ...desktopChrome, viewport: { width: 1920, height: 1080 } } },
  ],

  // Playwright starts these in order and waits for each, so both builds finish before testing.
  webServer: [
    {
      command: 'npm run build && npm run build:drafts && npx astro preview --port 4322 --ignore-lock',
      url: PROD_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
    },
    {
      command: 'SHOW_DRAFTS=true npx astro preview --port 4323 --ignore-lock',
      url: DRAFTS_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
