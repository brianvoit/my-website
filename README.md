# brianvoit.com

Personal site built with [Astro](https://astro.build) and hosted on Vercel. It follows the visitor's system light/dark setting.

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:4321. Run `npm run build` to check the production build (output goes to `dist/`).

## Edit the basics

Everything personal is in [`src/site.config.ts`](src/site.config.ts):

- `title`, `description`: the home page title tag and meta description
- `intro`: the paragraph in the hero
- `openTo`: what you're open to (shows a green pill in the hero; leave `''` to hide)
- `workIntro`: the line next to the Latest Work heading
- `photographyIntro`: one line next to the Photography heading on the home page
- `contactIntro`: the line under "Say hi!"
- `email`, `linkedin`: contact buttons (hidden while empty)
- `projects`: the "Latest Work" list, in order. Each has a `type` label (e.g. "Web app") and a button label (`cta`)

The image people see when a link to the site is shared is `public/og.png` (1200×630). Photo project pages use their cover photo instead.

## Post a photo project

1. Make a folder in `src/content/photography/`. The folder name becomes the URL, so `src/content/photography/north-shore/` is published at `/photography/north-shore/`.
2. Put your photos in it (JPG or PNG). See "How photos are served" below for what happens to them.
3. Add an `index.md` next to them:

```md
---
title: North Shore
date: 2026-10-12
description: "North Shore: 12 photos of waves and ice on Lake Superior, winter 2026. A photo series by Brian Voit."  # optional
location: Lake Superior        # optional
camera: Fujifilm X100V         # optional
cover: ./cover.jpg
coverAlt: Waves breaking on dark rocks at sunrise
photos:
  - src: ./01.jpg
    alt: Fog over the St. Croix River at sunrise, pines in the foreground
    caption: Optional caption under the photo
  - src: ./02.jpg
    alt: Fog over the St. Croix River at sunrise, pines in the foreground
---

What it is, why you shot it, and one detail that sticks with you. This shows under the title.
```

For `alt`, describe what's actually in the frame. If you leave out `description`, the page writes one from the title, location and date ("North Shore: 12 photos from Lake Superior, October 2026. A photo series by Brian Voit.").

4. Commit and push. Vercel rebuilds the site and the project appears on the home page (newest three) and on `/photography`.

### How photos are served

Visitors never download your original files. When the site builds, every photo is turned into WebP copies (settings in [`src/lib/images.ts`](src/lib/images.ts)):

- **Resized:** several widths per photo (400 to 2000 px), and the browser picks the smallest one that fits the screen. "Open full size" links to a WebP no wider than 2400 px.
- **Compressed:** WebP at quality 78. Raise or lower `quality` in `src/lib/images.ts` to trade file size for detail.
- **Stripped:** camera metadata, including GPS location, is removed. Photos are rotated the right way up first.
- **Link previews:** each project gets one 1200×630 JPEG cropped from its cover, used only when the page is shared (some apps that make link previews still ignore WebP).

The tests fail if a page ever serves a photo that isn't WebP, is heavier than 0.4 bytes per pixel or 1.5 MB, still carries camera metadata, or if an original file ends up in the build.

Your originals are still stored in the GitHub repo, so very large files make it slow to clone. Exporting at about 3000–4000 px on the long side (JPEG quality 90) keeps it lean and is still more than the site ever serves. Every photo is processed on each build, so builds get slower as the collection grows.

Add `draft: true` to keep a project off the live site while you work on it; drafts still show in `npm run dev`. The three `example-*` folders are drafts that show the layout. They never appear on the live site, and the tests use them (example-one/01.jpg carries fake camera and GPS data to prove it gets stripped), so leave them in place.

## Tests

The site has a [Playwright](https://playwright.dev) test suite in `tests/`. It builds the site twice (as visitors see it, and with the draft example photo projects included), then checks every page at seven screen sizes: 320 and 375 px phones, an iPhone in Safari, 768 px and 1024 px tablets, and 1280 and 1920 px desktops, in light and dark mode.

What it checks:

- **Pages:** each page loads without errors and has its own title tag, unknown URLs show the 404 page (kept out of search), canonical URLs, sitemap and robots.txt use www.brianvoit.com, the share image exists, and drafts stay out of the live build
- **Navigation:** every menu link, "Opinions" opening in a new tab, "Hire me" jumping to the contact block, the Email me / GitHub buttons
- **Photography:** cards, project pages, tags, gallery, captions, "Next project" cycling
- **Photo files:** every photo is a resized, compressed WebP with camera/GPS metadata removed; full-size links and link previews never use the original; no original files in the build
- **Light/dark:** colors follow the system setting and switch live; animations stop for "reduce motion"
- **Layout:** no sideways scrolling or text spilling out at any size, tap targets at least 44 px on touch screens, photo grid and gallery columns change at the right widths
- **Accessibility:** automated WCAG 2.2 AA checks (contrast, labels, alt text) with axe, plus keyboard focus
- **Headings and SEO:** one H1 per page, headings in order (H1 → H2 → H3 → H4, no skipped levels) and sized by level, header/main/footer landmarks, title and description lengths, structured data (person, site, breadcrumbs, photo galleries), image sizes set to avoid layout jumps, and internal links all using the trailing-slash URL

```bash
npx playwright install chromium webkit   # once
npm test                                 # run everything
npm run test:screens                     # save full-page screenshots to test-results/screens/
npm run test:report                      # open the last HTML report
```

GitHub Actions runs the suite on every push to `main` and on pull requests (`.github/workflows/test.yml`).
