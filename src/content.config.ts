import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One folder per photo project: src/content/photography/<slug>/index.md plus its photos.
const photography = defineCollection({
  loader: glob({ pattern: '*/index.md', base: './src/content/photography' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      // Search/social description. Optional: one is written from the title, place and date.
      description: z.string().optional(),
      date: z.coerce.date(),
      location: z.string().optional(),
      camera: z.string().optional(),
      cover: image(),
      coverAlt: z.string(),
      photos: z
        .array(
          z.object({
            src: image(),
            alt: z.string(),
            caption: z.string().optional(),
          }),
        )
        .default([]),
      draft: z.boolean().default(false),
    }),
});

export const collections = { photography };
