// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SHOW_DRAFTS=true builds a copy that includes draft photo projects (used by the test suite).
const showDrafts = process.env.SHOW_DRAFTS === 'true';

export default defineConfig({
  site: 'https://www.brianvoit.com',
  outDir: showDrafts ? './dist-drafts' : './dist',
  integrations: [sitemap()],
});
