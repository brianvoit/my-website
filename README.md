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

- `intro`: the paragraph in the hero
- `openTo`: what you're open to (shows a green pill in the hero; leave `''` to hide)
- `email`, `linkedin`: contact buttons (hidden while empty)
- `photographyIntro`: one line next to the Photography heading
- `projects`: the "Latest Work" list, in order

## Post a photo project

1. Make a folder in `src/content/photography/`. The folder name becomes the URL, so `src/content/photography/north-shore/` is published at `/photography/north-shore/`.
2. Put your photos in it (JPG or PNG; full size is fine, the site makes resized AVIF/WebP copies when it builds).
3. Add an `index.md` next to them:

```md
---
title: North Shore
date: 2026-10-12
location: Lake Superior        # optional
camera: Fujifilm X100V         # optional
cover: ./cover.jpg
coverAlt: Waves breaking on dark rocks at sunrise
photos:
  - src: ./01.jpg
    alt: Short description of the photo
    caption: Optional caption under the photo
  - src: ./02.jpg
    alt: Short description of the photo
---

A few sentences about the project. This shows under the title.
```

4. Commit and push. Vercel rebuilds the site and the project appears on the home page (newest three) and on `/photography`.

Add `draft: true` to keep a project off the live site while you work on it; drafts still show in `npm run dev`. The three `example-*` folders are drafts that show the layout. Delete them once you've added a real project.

## Tests

The site has a [Playwright](https://playwright.dev) test suite in `tests/`. It builds the site twice (as visitors see it, and with the draft example photo projects included), then checks every page at seven screen sizes: 320 and 375 px phones, an iPhone in Safari, 768 px and 1024 px tablets, and 1280 and 1920 px desktops, in light and dark mode.

What it checks:

- **Pages:** each page loads without errors, unknown URLs show the 404 page, canonical URLs, sitemap and robots.txt use www.brianvoit.com, and drafts stay out of the live build
- **Navigation:** every menu link, "Opinions" opening in a new tab, "Hire me" jumping to the contact block, the Email me / GitHub buttons
- **Photography:** cards, project pages, tags, gallery, captions, resized images, "Next project" cycling
- **Light/dark:** colors follow the system setting and switch live; animations stop for "reduce motion"
- **Layout:** no sideways scrolling or text spilling out at any size, tap targets at least 44 px on touch screens, photo grid and gallery columns change at the right widths
- **Accessibility:** automated WCAG 2.2 AA checks (contrast, labels, alt text) with axe, plus keyboard focus

```bash
npx playwright install chromium webkit   # once
npm test                                 # run everything
npm run test:screens                     # save full-page screenshots to test-results/screens/
npm run test:report                      # open the last HTML report
```

GitHub Actions runs the suite on every push to `main` and on pull requests (`.github/workflows/test.yml`).
