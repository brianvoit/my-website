import { getCollection, type CollectionEntry } from 'astro:content';

export type PhotoProject = CollectionEntry<'photography'>;

/** Published photo projects, newest first. Drafts show in `npm run dev` only. */
export async function getPhotoProjects(): Promise<PhotoProject[]> {
  const all = await getCollection('photography', ({ data }) => import.meta.env.DEV || !data.draft);
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export function photoCount(project: PhotoProject): number {
  return project.data.photos.length + 1; // gallery + cover
}

export function projectHref(project: PhotoProject): string {
  return `/photography/${project.id}/`;
}
