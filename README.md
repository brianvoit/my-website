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
- `workIntro`: the line next to the Latest Work heading (and under the title on `/work/`)
- `photographyIntro`: one line next to the Photography heading on the home page
- `contactIntro`: the line under "Say hi!"
- `email`, `linkedin`: contact buttons (hidden while empty)

The image people see when a link to the site is shared is `public/og.png` (1200×630). Photo project pages use their cover photo instead.

## Add or change a project

Each project is one file in [`src/content/projects/`](src/content/projects/), and gets its own page. The file name is the URL: `daily-tables.md` is published at `/work/daily-tables/`. Nothing is pulled from GitHub, so you choose which projects appear and what they're called.

```md
---
name: Daily Tables                 # the title everywhere
type: Web app                      # the small label above it
category: GameApplication          # for search engines: GameApplication, BusinessApplication, LifestyleApplication, ...
summary: "One or two sentences."   # the tile, the page intro, and the search/social description (50–160 characters)
order: 1                           # position in every list; the home page shows the first four
links:                             # optional: the buttons at the top of the page; the first is the big
  - label: Play today's hand       #   one, and the button on the project's tile. Leave out while
    href: https://dailytables.com  #   there's nothing to try yet, and say why in `note`
source: https://github.com/you/repo   # optional: adds a "View source" button
note: Built for the 2026 World Cup.   # optional: a short line under the buttons
draft: true                           # optional: keeps it off the live site (still in `npm run dev`)
---

## What it is

## What it does

## Why I built it

## Problems it solves
```

Write the page under those four headings (the tests expect them, in that order). Lists, **bold** and links work as usual in Markdown.

- **Rename a project:** change `name`. To change its URL too, rename the file.
- **Reorder:** change the `order` numbers.
- **Remove one:** delete its file, or add `draft: true` to keep it for later.

The tests fail while any project still has a `TODO(` in it, so a half-written page can't go live.

## Post a photo project

Photo projects come straight from **Apple Photos**: put an album in the **Website** folder and it becomes a gallery at `/photography/<album-name>/` that night (the sync runs at midnight, or right away with `photo-sync/try.sh`). Its photos are served from Cloudflare R2 at `photos.brianvoit.com`, not from this repo.

A script on your Mac ([`photo-sync/`](photo-sync/README.md)) does the work: it exports new or edited photos, turns them into WebP copies (resized, camera and GPS data removed), uploads them, and pushes a small `photos.json` per album to `main`. Vercel then rebuilds. Setup, the full list of what maps from Photos, and troubleshooting are in [`photo-sync/README.md`](photo-sync/README.md).

The short version:

- **Album name** → title and URL. **Photo order** → gallery order; the first photo is the cover.
- **Caption** in Photos → the photo's description for screen readers (alt text). **Title** → caption under the photo.
- Only photos whose original is a **JPG, PNG or HEIC** are published. **RAW photos are never published**, even edited; the log lists every skipped file.
- Add an `index.md` next to a gallery's `photos.json` for intro text and overrides (title, description, location, camera, `draft: true`). The script never touches it.
- Take an album out of the Website folder and the gallery is hidden; put it back and it returns.

### How photos are served

Visitors never download your original files; they never leave your Mac. photo-sync makes the files before upload (settings in [`photo-sync/photo_sync/images.py`](photo-sync/photo_sync/images.py)):

- **Resized:** WebP copies from 400 to 2,000 px wide, and the browser picks the smallest one that fits the screen. "Open full size" links to a WebP no bigger than 2,400 px on its longest side.
- **Compressed:** WebP at quality 78. If a file would be heavier than 0.4 bytes per pixel or 1.5 MB, the quality is lowered, and if that's not enough (very detailed photos), that copy is made a little smaller until it fits.
- **Stripped:** camera metadata, including GPS location, and color profiles are removed. Photos are rotated the right way up and converted to sRGB first.
- **Link previews:** each gallery gets one 1200×630 JPEG cropped from its cover, used only when the page is shared.

The script checks every file and refuses to upload one that breaks those rules. The site's tests check the same things on what pages actually serve.

The three `example-*` galleries are drafts that show the layout. They never appear on the live site, and the tests use them, so leave them in place. Their photos are built from `photo-sync/tests/fixtures/` into `public/photo-fixtures/`, which is left out of live builds.

## Tests

The site has a [Playwright](https://playwright.dev) test suite in `tests/`. It builds the site twice (as visitors see it, and with the draft example photo projects included), then checks every page at seven screen sizes: 320 and 375 px phones, an iPhone in Safari, 768 px and 1024 px tablets, and 1280 and 1920 px desktops, in light and dark mode.

What it checks:

- **Pages:** each page loads without errors and has its own title tag, unknown URLs show the 404 page (kept out of search), canonical URLs, sitemap and robots.txt use www.brianvoit.com, the share image exists, and drafts stay out of the live build
- **Navigation:** every menu link, "Opinions" opening in a new tab, "Hire me" jumping to the contact block, the Email me / GitHub buttons
- **Header:** stays at the top while scrolling on every page; on phones (640px and narrower) the menu folds into a Menu button that opens, closes with Escape, a tap outside or a link, and stays open without JavaScript; on the home page it's see-through over the hero; in-page links land below it; project names on the home and Work pages fit on one line
- **Work:** every project has a page with its first link visible at the top without scrolling, the four sections, and working tiles and "Next project" links; no `TODO(` prompts left in project files
- **Photography:** cards, project pages, tags, gallery, captions, "Next project" cycling
- **Photo files:** every photo is a resized, compressed WebP with camera/GPS metadata removed; full-size links and link previews never use the original; no original files in the build; gallery files only point at processed copies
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

GitHub Actions runs the suite on every push to `main` and on pull requests (`.github/workflows/test.yml`), along with the photo-sync tests (`photo-sync/tests`, run with pytest).
