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

export const collections = { galleries, galleryText };
