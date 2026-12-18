import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Each photo project is a folder in src/content/photography/<slug>/ holding:
//   photos.json  written by photo-sync from an album in Apple Photos (don't edit by hand)
//   index.md     optional, yours: intro text plus overrides for title, date, place, etc.
// The folder name is the URL: /photography/<slug>/.
const base = './src/content/photography';
const folderId = ({ entry }: { entry: string }) => entry.split('/')[0];

const size = z.number().int().positive();

const photo = z.object({
  id: z.string(),
  fingerprint: z.string(),
  alt: z.string().min(1),
  caption: z.string().nullable(),
  width: size,
  height: size,
  srcset: z.array(z.object({ src: z.string(), width: size })).min(1),
  full: z.object({ src: z.string(), width: size, height: size }),
});

const galleries = defineCollection({
  loader: glob({ pattern: '*/photos.json', base, generateId: folderId }),
  schema: z.object({
    title: z.string(),
    // The Photos album it came from; null for the example galleries.
    album: z.object({ uuid: z.string(), name: z.string() }).nullable(),
    date: z.coerce.date(),
    location: z.string().nullable(),
    camera: z.string().nullable(),
    // Set when the album leaves the Website folder in Photos. Hidden galleries are never built.
    hidden: z.boolean(),
    // 1200×630 JPEG used only for link previews.
    share: z.object({ src: z.string(), width: size, height: size, from: z.string() }),
    photos: z.array(photo).min(1),
  }),
});

const galleryText = defineCollection({
  loader: glob({ pattern: '*/index.md', base, generateId: folderId }),
  schema: z.object({
    title: z.string().optional(),
    // Search/social description. Optional: one is written from the title, place and date.
    description: z.string().optional(),
    date: z.coerce.date().optional(),
    location: z.string().optional(),
    camera: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

// Work: one Markdown file per project in src/content/projects/<slug>.md, shown at /work/<slug>/.
// The file name is the URL. The body holds the page's sections (What it is, What it does, ...).
const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: z.object({
    name: z.string(),
    // Short label above the name, e.g. 'Web app'.
    type: z.string(),
    // What kind of app it is, for search engines (schema.org applicationCategory).
    category: z.enum([
      'GameApplication', 'BusinessApplication', 'LifestyleApplication', 'FinanceApplication',
      'UtilitiesApplication', 'DeveloperApplication', 'SportsApplication', 'HealthApplication',
      'EducationalApplication', 'TravelApplication', 'EntertainmentApplication', 'SocialNetworkingApplication',
    ]),
    // One or two sentences: the tile on the home page, the page intro, and the search/social
    // description (which is why it must fit in a search result).
    summary: z.string().min(50).max(160),
    // Position in every list, 1 first. The home page shows the first four.
    order: z.number().int(),
    // The buttons at the top of the page. The first is the big one, and the one on the tile.
    // Leave it out while there's nothing to try yet (say why in `note`).
    links: z.array(z.object({ label: z.string(), href: z.string().url() })).default([]),
    // The code on GitHub, shown as a "View source" button after the links.
    source: z.string().url().optional(),
    // A short line under the buttons, e.g. 'Built for the 2026 World Cup.'
    note: z.string().optional(),
    // Keeps it off the live site (still shows in `npm run dev`).
    draft: z.boolean().default(false),
  }),
});

export const collections = { galleries, galleryText, projects };
