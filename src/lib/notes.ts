import { getCollection, type CollectionEntry } from 'astro:content';

export type NoteEntry = CollectionEntry<'notes'>;

/** Every essay that may be read, newest first. A preview copy also shows the drafts. */
export async function getNotes(): Promise<NoteEntry[]> {
  const preview = import.meta.env.DEV || process.env.VERCEL_ENV === 'preview';
  const all = await getCollection('notes', ({ data }) => data.published || preview);
  return all.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}
