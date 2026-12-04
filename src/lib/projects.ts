import { getCollection, type CollectionEntry } from 'astro:content';

export type ProjectEntry = CollectionEntry<'projects'>;

export async function getProjects(): Promise<ProjectEntry[]> {
  // Drafts are only visible in dev
  const projects = await getCollection('projects', ({ data }) => data.published || import.meta.env.DEV);
  return projects.sort((a, b) => a.data.order - b.data.order || b.data.year - a.data.year);
}
