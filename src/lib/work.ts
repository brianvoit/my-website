import { getCollection, type CollectionEntry } from 'astro:content';

export type Project = CollectionEntry<'projects'>;

/** Published projects in display order. Drafts show in `npm run dev` and SHOW_DRAFTS=true builds. */
export async function getProjects(): Promise<Project[]> {
  const all = await getCollection(
    'projects',
    ({ data }) => import.meta.env.DEV || process.env.SHOW_DRAFTS === 'true' || !data.draft,
  );
  return all.sort((a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name));
}

export function projectHref(project: Project): string {
  return `/work/${project.id}/`;
}

/** The tile colors rotate terracotta → sage → mustard. */
export const TONES = ['t1', 't2', 't3'] as const;
