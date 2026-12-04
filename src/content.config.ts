import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// A `slug` in frontmatter overrides the entry id, which is the note's URL
const notes = defineCollection({
  loader: glob({
    base: './src/content/notes',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    title_zh: z.string().optional(),
    title_en: z.string().optional(),
    description: z.string().optional(),
    description_zh: z.string().optional(),
    description_en: z.string().optional(),
    /** Short overline shown above the article title, e.g. "Field notes" */
    kicker: z.string().optional(),
    /** List on the desktop's Featured panel */
    featured: z.boolean().default(false),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    published: z.boolean().default(false),
    lang: z.enum(['zh', 'en']).optional(),
    translationOf: z.string().optional(),
  }),
});

// Portfolio entries shown in the Portfolio explorer window
const projects = defineCollection({
  loader: glob({
    base: './src/content/projects',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    year: z.number().int(),
    role: z.string().optional(),
    stack: z.array(z.string()).default([]),
    url: z.url().optional(),
    repo: z.url().optional(),
    status: z.enum(['live', 'in-progress', 'archived']).default('live'),
    /** Screenshot path under /public, e.g. /projects/site.png */
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    featured: z.boolean().default(false),
    order: z.number().default(0),
    published: z.boolean().default(false),
  }),
});

export const collections = { notes, projects };
