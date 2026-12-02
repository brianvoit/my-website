// @ts-check
import { rm } from 'node:fs/promises';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SHOW_DRAFTS=true builds a copy that includes draft photo projects (used by the test suite).
const showDrafts = process.env.SHOW_DRAFTS === 'true';

/**
 * public/photo-fixtures holds the example galleries' photos, used only by the tests.
 * Leave them out of every build except the drafts build.
 */
const dropPhotoFixtures = {
  name: 'drop-photo-fixtures',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      if (!showDrafts) await rm(new URL('photo-fixtures/', dir), { recursive: true, force: true });
    },
  },
};

export default defineConfig({
  site: 'https://www.brianvoit.com',
  outDir: showDrafts ? './dist-drafts' : './dist',
  integrations: [sitemap(), dropPhotoFixtures],
});
