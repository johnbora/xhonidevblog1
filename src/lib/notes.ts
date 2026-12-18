import { getCollection, type CollectionEntry } from 'astro:content';

export type NoteEntry = CollectionEntry<'notes'>;

export async function getNotes(): Promise<NoteEntry[]> {
  const all = await getCollection('notes', ({ data }) => data.published || import.meta.env.DEV);
  return all.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}
