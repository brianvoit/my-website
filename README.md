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
