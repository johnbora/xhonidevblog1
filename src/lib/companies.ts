import { getCollection, type CollectionEntry } from 'astro:content';

export type CompanyEntry = CollectionEntry<'companies'>;

export async function getCompanies(): Promise<CompanyEntry[]> {
  const all = await getCollection('companies');
  return all.sort((a, b) => a.data.order - b.data.order);
}
