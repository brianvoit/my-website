import { getCollection, type CollectionEntry } from 'astro:content';
import { site } from '../site.config';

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

/** Where each kind of project runs, for search engines (schema.org operatingSystem). */
const PLATFORMS: Record<string, string> = {
  'Web app': 'Web browser',
  'Web game': 'Web browser',
  'Browser extension': 'Firefox, Chrome',
  'iPhone app': 'iOS',
  'iPhone & Mac app': 'iOS, macOS',
};

/** The project as schema.org structured data. Its @id lets other pages point at it. */
export function appSchema(project: Project) {
  const { name, type, category, summary, links, source } = project.data;
  const pageUrl = `${site.url}${projectHref(project)}`;
  const elsewhere = [...links.map((l) => l.href), source].filter((u): u is string => !!u);
  return {
    '@type': 'SoftwareApplication',
    '@id': `${pageUrl}#app`,
    name,
    description: summary,
    applicationCategory: category,
    applicationSubCategory: type,
    ...(PLATFORMS[type] && { operatingSystem: PLATFORMS[type] }),
    url: links[0]?.href ?? pageUrl,
    mainEntityOfPage: pageUrl,
    author: { '@id': `${site.url}/#person` },
    ...(elsewhere.length && { sameAs: elsewhere }),
  };
}
