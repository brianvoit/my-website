import { getCollection, type CollectionEntry } from 'astro:content';

export type Photo = CollectionEntry<'galleries'>['data']['photos'][number];

export type PhotoProject = {
  /** Folder name, used in the URL. */
  id: string;
  title: string;
  description?: string;
  date: Date;
  location?: string;
  camera?: string;
  draft: boolean;
  /** All photos in album order; the first is the cover. */
  photos: Photo[];
  cover: Photo;
  share: CollectionEntry<'galleries'>['data']['share'];
  /** The hand-written index.md (intro text), if the folder has one. */
  text?: CollectionEntry<'galleryText'>;
};

const showDrafts = () => import.meta.env.DEV || process.env.SHOW_DRAFTS === 'true';

/**
 * Published photo projects, newest first: photos.json merged with the optional index.md.
 * Hidden galleries (album removed from Photos) never show. Drafts show in `npm run dev`
 * and SHOW_DRAFTS=true builds.
 */
export async function getPhotoProjects(): Promise<PhotoProject[]> {
  const [galleries, texts] = await Promise.all([getCollection('galleries'), getCollection('galleryText')]);
  const textById = new Map(texts.map((t) => [t.id, t]));

  const projects = galleries
    .filter((g) => !g.data.hidden)
    .map(({ id, data }): PhotoProject => {
      const text = textById.get(id);
      const own = text?.data;
      return {
        id,
        title: own?.title ?? data.title,
        description: own?.description,
        date: own?.date ?? data.date,
        location: own?.location ?? data.location ?? undefined,
        camera: own?.camera ?? data.camera ?? undefined,
        draft: own?.draft ?? false,
        photos: data.photos,
        cover: data.photos[0],
        share: data.share,
        text,
      };
    })
    .filter((p) => showDrafts() || !p.draft);

  return projects.sort((a, b) => b.date.getTime() - a.date.getTime());
}

export function photoCount(project: PhotoProject): number {
  return project.photos.length;
}

export function projectHref(project: PhotoProject): string {
  return `/photography/${project.id}/`;
}
