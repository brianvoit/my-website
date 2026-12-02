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

- **Resized:** WebP copies from 400 to 2,000 px wide, and the browser picks the smallest one that fits the screen. "Open full size" links to a WebP no wider than 2,400 px.
- **Compressed:** WebP at quality 78, lowered automatically if a file would be heavier than 0.4 bytes per pixel or 1.5 MB.
- **Stripped:** camera metadata, including GPS location, and color profiles are removed. Photos are rotated the right way up and converted to sRGB first.
- **Link previews:** each gallery gets one 1200×630 JPEG cropped from its cover, used only when the page is shared.

The script checks every file and refuses to upload one that breaks those rules. The site's tests check the same things on what pages actually serve.

The three `example-*` galleries are drafts that show the layout. They never appear on the live site, and the tests use them, so leave them in place. Their photos are built from `photo-sync/tests/fixtures/` into `public/photo-fixtures/`, which is left out of live builds.

## Tests

The site has a [Playwright](https://playwright.dev) test suite in `tests/`. It builds the site twice (as visitors see it, and with the draft example photo projects included), then checks every page at seven screen sizes: 320 and 375 px phones, an iPhone in Safari, 768 px and 1024 px tablets, and 1280 and 1920 px desktops, in light and dark mode.

What it checks:

- **Pages:** each page loads without errors and has its own title tag, unknown URLs show the 404 page (kept out of search), canonical URLs, sitemap and robots.txt use www.brianvoit.com, the share image exists, and drafts stay out of the live build
- **Navigation:** every menu link, "Opinions" opening in a new tab, "Hire me" jumping to the contact block, the Email me / GitHub buttons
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
