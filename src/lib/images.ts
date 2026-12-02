import type { Photo } from './photography';

/**
 * Photos are processed before they reach the site: photo-sync turns every photo into
 * WebP copies at several widths (camera/GPS metadata removed) and uploads them to
 * photos.brianvoit.com. See photo-sync/photo_sync/images.py for the settings.
 * The site only picks which copy each screen should download.
 */

/** "url 400w, url 800w, ..." for the browser to choose from. */
export function srcset(photo: Photo): string {
  return photo.srcset.map((s) => `${s.src} ${s.width}w`).join(', ');
}

/** A sensible single file for browsers that ignore srcset: the first copy at least `min` wide. */
export function fallbackSrc(photo: Photo, min = 800): string {
  return (photo.srcset.find((s) => s.width >= min) ?? photo.srcset[photo.srcset.length - 1]).src;
}
