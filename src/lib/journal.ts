import { getCollection, type CollectionEntry } from 'astro:content';

export type JournalEntry = CollectionEntry<'journal'>;

export async function getJournalEntries(): Promise<JournalEntry[]> {
  const all = await getCollection('journal', ({ data }) => data.published || import.meta.env.DEV);
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}
