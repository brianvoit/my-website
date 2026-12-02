import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';

/**
 * How photos are served. Every photo on the site goes through these settings, so the
 * original JPG/PNG files in src/content/photography are never sent to visitors.
 *
 * - WebP only, resized to a few widths so each screen downloads the smallest one that fits.
 * - Quality 78 is visually indistinguishable from the original for photos at these sizes.
 * - Camera metadata (EXIF, including GPS location) is stripped; orientation is applied first.
 */
export const PHOTO = {
  format: 'webp',
  quality: 78,
} as const;

/** Widths generated for each place a photo appears. */
export const WIDTHS = {
  card: [480, 800],
  cardLarge: [640, 960, 1400],
  lead: [800, 1400, 2000],
  gallery: [400, 800, 1200],
};

/** Longest side of the "open full size" version of a gallery photo. */
const FULL_SIZE = 2400;

/** A single large WebP for the full-size view, never wider than the original. */
export async function fullSize(src: ImageMetadata) {
  const width = Math.min(src.width, FULL_SIZE);
  return getImage({ src, width, ...PHOTO });
}

/**
 * The 1200×630 link-preview image for a project, cropped from its cover.
 * This one is a JPEG: some apps that build link previews still ignore WebP.
 * It is only fetched by those apps, never shown on the site.
 */
export async function shareImage(src: ImageMetadata) {
  return getImage({ src, width: 1200, height: 630, fit: 'cover', format: 'jpeg', quality: 80 });
}
