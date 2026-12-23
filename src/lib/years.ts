import { getCollection, type CollectionEntry } from 'astro:content';

export type YearEntry = CollectionEntry<'years'>;

/** Every year that may be read, newest first. A preview copy also shows the ones in progress. */
export async function getYears(): Promise<YearEntry[]> {
  const preview = import.meta.env.DEV || process.env.VERCEL_ENV === 'preview';
  const all = await getCollection('years', ({ data }) => data.published || preview);
  return all.sort((a, b) => b.data.year - a.data.year);
}

/** For the middle of a sentence: "the Year of Constellations". */
export function yearInSentence(name: string): string {
  return name.replace(/^The /, 'the ');
}
