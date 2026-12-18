import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './fixtures';

// Every project in src/content/projects gets a page at /work/<slug>/. These tests read the
// project files themselves, so they keep working as projects are added, renamed or reordered.

const DIR = 'src/content/projects';
const SECTIONS = ['What it is', 'What it does', 'Why I built it', 'Problems it solves'];

type ProjectFile = { slug: string; name: string; order: number; firstLink?: string; source?: string; draft: boolean; text: string };

function readProjects(): ProjectFile[] {
  return readdirSync(DIR)
    .filter((f) => f.endsWith('.md'))
    .map((file) => {
      const text = readFileSync(join(DIR, file), 'utf8');
      const field = (name: string) => text.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))?.[1].trim().replace(/^["']|["']$/g, '');
      return {
        slug: file.replace(/\.md$/, ''),
        name: field('name')!,
        order: Number(field('order')),
        firstLink: text.match(/^links:\s*\n\s*-\s*label:.*\n\s*href:\s*(\S+)/m)?.[1],
        source: field('source'),
        draft: field('draft') === 'true',
        text,
      };
    })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

const projects = readProjects().filter((p) => !p.draft);

test('/work/ lists every project in order, and each name opens its page', async ({ page }) => {
  await page.goto('/work/');
  await expect(page.locator('.project-name')).toHaveText(projects.map((p) => p.name));
  for (const p of projects) {
    await expect(page.getByRole('link', { name: p.name, exact: true })).toHaveAttribute('href', `/work/${p.slug}/`);
  }
  await page.getByRole('link', { name: projects[0].name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/work/${projects[0].slug}/$`));
});

test('clicking anywhere on a tile opens the project page; its button goes straight to the app', async ({ page }) => {
  await page.goto('/work/');
  const tile = page.locator('.project').first();
  await expect(tile.locator('.project-cta')).toHaveAttribute('href', projects[0].firstLink);
  const box = (await tile.locator('.project-desc').boundingBox())!;
  await page.mouse.click(box.x + 5, box.y + 5);
  await expect(page).toHaveURL(new RegExp(`/work/${projects[0].slug}/$`));
});

for (const p of projects) {
  test(`${p.name}: page with the links to try it at the top, then the four sections`, async ({ page }) => {
    const res = await page.goto(`/work/${p.slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.name);

    // The first link is the big button, visible without scrolling on every screen size.
    // A project with nothing to try yet has no buttons, just its note.
    const actions = page.locator('.actions a');
    if (!p.firstLink) {
      await expect(actions).toHaveCount(0);
      await expect(page.locator('.note')).toBeVisible();
    } else {
      await expect(actions.first()).toHaveAttribute('href', p.firstLink);
      await expect(actions.first()).toHaveClass(/primary/);
      await expect(actions.first()).toBeInViewport();
    }
    if (p.source && p.source !== p.firstLink) {
      await expect(page.locator('.actions').getByRole('link', { name: /View source/ })).toHaveAttribute('href', p.source);
    }

    await expect(page.locator('.story h2')).toHaveText(SECTIONS);
  });
}

test('Next project cycles through every project and back to the first', async ({ page }) => {
  await page.goto(`/work/${projects[0].slug}/`);
  for (const p of [...projects.slice(1), projects[0]]) {
    await page.getByRole('link', { name: /Next project/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.name);
  }
});

test('project pages have breadcrumbs and app data for search results', async ({ page }) => {
  const p = projects[0];
  await page.goto(`/work/${p.slug}/`);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const byType = Object.fromEntries(data['@graph'].map((n: { '@type': string }) => [n['@type'], n]));
  expect(byType.BreadcrumbList.itemListElement.map((i: { name: string }) => i.name)).toEqual(['Home', 'Work', p.name]);
  expect(byType.SoftwareApplication.name).toBe(p.name);
  expect(byType.SoftwareApplication.url).toBe(p.firstLink);
});

test('every project page is written: no TODO prompts left in src/content/projects', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'checks files, so once is enough');
  const unfinished = projects.filter((p) => p.text.includes('TODO(')).map((p) => `${p.slug}.md`);
  expect(unfinished, 'answer the TODO(Brian) prompts in these files').toEqual([]);
});
