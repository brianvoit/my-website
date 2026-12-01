import { getCollection, type CollectionEntry } from 'astro:content';

export type PhotoProject = CollectionEntry<'photography'>;

/** Published photo projects, newest first. Drafts show in `npm run dev` and SHOW_DRAFTS=true builds. */
export async function getPhotoProjects(): Promise<PhotoProject[]> {
  const all = await getCollection('photography', ({ data }) => import.meta.env.DEV || process.env.SHOW_DRAFTS === 'true' || !data.draft);
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export function photoCount(project: PhotoProject): number {
  return project.data.photos.length + 1; // gallery + cover
}

export function projectHref(project: PhotoProject): string {
  return `/photography/${project.id}/`;
}
