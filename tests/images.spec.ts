import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect, DRAFTS_URL, DRAFT_PROJECT } from './fixtures';

// Photos must reach visitors as lean WebP files: resized, compressed, and with the
// camera's metadata (including GPS location) removed. photo-sync makes these files
// before upload (and checks them itself); these tests check what pages actually serve.
// The example galleries are processed the same way from photo-sync/tests/fixtures,
// where example-one/01.jpg has fake camera and GPS data written into it.

const PAGES = ['/', '/photography/', `${DRAFTS_URL}/`, `${DRAFTS_URL}/photography/`, DRAFT_PROJECT];

/** Most bytes allowed per pixel. Typical WebP photos at quality 78 are 0.1–0.25. */
const MAX_BYTES_PER_PIXEL = 0.4;
/** No single photo file may be bigger than this, whatever its size. */
const MAX_FILE_BYTES = 1.5 * 1024 * 1024;

/** Every photo URL a page can download: img src/srcset, <source> srcset, and full-size links. */
function photoUrls(page: Page) {
  return page.evaluate(() => {
    const urls = new Set<string>();
    const add = (u: string | null) => u && urls.add(new URL(u, location.href).href);
    const addSrcset = (s: string | null) => s?.split(',').forEach((part) => add(part.trim().split(/\s+/)[0]));
    for (const img of document.querySelectorAll('img')) {
      add(img.getAttribute('src'));
      addSrcset(img.getAttribute('srcset'));
    }
    for (const source of document.querySelectorAll('source')) addSrcset(source.getAttribute('srcset'));
    for (const a of document.querySelectorAll<HTMLAnchorElement>('.gallery a[href]')) add(a.getAttribute('href'));
    return [...urls];
  });
}

/** Width and height from a WebP file's header (lossy, lossless or extended). */
function webpSize(buf: Buffer) {
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  if (chunk === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`not a WebP file (chunk "${chunk}")`);
}

async function fetchPhoto(request: APIRequestContext, url: string) {
  const res = await request.get(url);
  expect(res.ok(), `${url} loads`).toBeTruthy();
  return { type: res.headers()['content-type'], body: await res.body() };
}

for (const url of PAGES) {
  test(`every photo on ${url.replace(DRAFTS_URL, '(drafts)')} is a lean WebP without camera metadata`, async ({
    page,
    request,
  }) => {
    await page.goto(url);
    const urls = await photoUrls(page);
    const problems: string[] = [];
    for (const src of urls) {
      if (src.endsWith('.svg')) continue;
      const { type, body } = await fetchPhoto(request, src);
      const name = src.split('/').pop();
      if (type !== 'image/webp' || body.toString('ascii', 8, 12) !== 'WEBP') {
        problems.push(`${name} is ${type}, not WebP`);
        continue;
      }
      const { w, h } = webpSize(body);
      const perPixel = body.length / (w * h);
      if (perPixel > MAX_BYTES_PER_PIXEL) problems.push(`${name} ${w}×${h} is ${body.length} bytes (${perPixel.toFixed(2)} bytes/pixel)`);
      if (body.length > MAX_FILE_BYTES) problems.push(`${name} is ${(body.length / 1048576).toFixed(1)} MB`);
      const text = body.toString('latin1');
      if (text.includes('EXIF') || text.includes('ExampleCam') || text.includes('GPS')) {
        problems.push(`${name} still has camera metadata`);
      }
    }
    expect(problems).toEqual([]);
  });
}

test('gallery photos offer several widths so phones download small files', async ({ page }) => {
  await page.goto(DRAFT_PROJECT);
  for (const img of await page.locator('.gallery img, .lead img').all()) {
    const srcset = (await img.getAttribute('srcset')) ?? '';
    const widths = [...srcset.matchAll(/\s(\d+)w/g)].map((m) => Number(m[1]));
    expect(widths.length, 'at least two sizes').toBeGreaterThanOrEqual(2);
    expect(await img.getAttribute('sizes')).toBeTruthy();
  }
});

test('"open full size" links go to a WebP no wider than 2400px, not the original', async ({ page, request }) => {
  await page.goto(DRAFT_PROJECT);
  const links = await page.locator('.gallery a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  expect(links.length).toBeGreaterThan(0);
  for (const href of links) {
    expect(href).toMatch(/\.webp$/);
    const { body } = await fetchPhoto(request, href);
    expect(webpSize(body).w).toBeLessThanOrEqual(2400);
  }
});

test('link previews use a small 1200×630 JPEG made from the cover, not the original', async ({ page, request }) => {
  await page.goto(DRAFT_PROJECT);
  const og = (await page.locator('meta[property="og:image"]').getAttribute('content'))!;
  const { type, body } = await fetchPhoto(request, new URL(og).pathname.replace(/^/, DRAFTS_URL));
  expect(type).toBe('image/jpeg');
  expect(body.length).toBeLessThan(300 * 1024);
  // JPEG frame header (SOF0/SOF2) holds the height then the width.
  const sof = body.findIndex((b, i) => b === 0xff && (body[i + 1] === 0xc0 || body[i + 1] === 0xc2));
  expect({ w: body.readUInt16BE(sof + 7), h: body.readUInt16BE(sof + 5) }).toEqual({ w: 1200, h: 630 });
  expect(body.toString('latin1')).not.toContain('ExampleCam');
});

test('the build never publishes original photo files', () => {
  // The live build carries no photos at all: they are served from photos.brianvoit.com.
  expect(existsSync(join('dist', 'photo-fixtures')), 'example photos are left out of the live build').toBe(false);
  for (const dir of ['dist', 'dist-drafts']) {
    const files = readdirSync(dir, { recursive: true }).map(String);
    const html = files
      .filter((f) => f.endsWith('.html'))
      .map((f) => readFileSync(join(dir, f), 'utf8'))
      .join('\n');
    const nonWebp = files.filter((f) => /\.(jpe?g|png|gif|tiff?|heic|avif)$/i.test(f) && f !== 'og.png');
    for (const file of nonWebp) {
      // The only non-WebP photos allowed are link-preview JPEGs, used in og:image and nowhere else.
      const name = file.split('/').pop()!;
      const uses = html.split(name).length - 1;
      const asPreview = html.split(`og:image" content="https://www.brianvoit.com/${file}"`).length - 1;
      expect(uses, `${dir}/${file} is used somewhere other than a link preview`).toBe(asPreview);
    }
  }
});

test('gallery files only point at processed WebP copies (and a JPEG link preview)', () => {
  const root = 'src/content/photography';
  for (const slug of readdirSync(root)) {
    const file = join(root, slug, 'photos.json');
    if (!existsSync(file)) continue;
    const gallery = JSON.parse(readFileSync(file, 'utf8'));
    for (const photo of gallery.photos) {
      for (const { src } of [...photo.srcset, photo.full]) expect(src, `${slug}: ${src}`).toMatch(/\.webp$/);
      expect(photo.full.width, `${slug}: full size is at most 2400px wide`).toBeLessThanOrEqual(2400);
    }
    expect(gallery.share.src).toMatch(/\.jpg$/);
    expect([gallery.share.width, gallery.share.height]).toEqual([1200, 630]);
  }
});
