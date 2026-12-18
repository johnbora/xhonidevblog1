import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { PILLAR_IDS, TRACK_IDS } from './consts';

// Engineering notes & vault-published posts
const notes = defineCollection({
  loader: glob({
    base: './src/content/notes',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    /** Short overline shown above the article title, e.g. "Architecture" or "Lab notes" */
    kicker: z.string().optional(),
    featured: z.boolean().default(false),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    published: z.boolean().default(false),
    track: z.enum(TRACK_IDS).optional(),
    tags: z.array(z.string()).default([]),
    /** Vault note path written by `pnpm vault:publish` */
    vaultSource: z.string().optional(),
  }),
});

// Proof-of-Work FDE Portfolio & Project Ledger
const projects = defineCollection({
  loader: glob({
    base: './src/content/projects',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    description: z.string(),
    pillar: z.enum(PILLAR_IDS).default('production'),
    year: z.number().int(),
    role: z.string().optional(),
    /** Concrete FDE outcome / proof highlight shown on ledger cards */
    impact: z.string().optional(),
    stack: z.array(z.string()).default([]),
    url: z.url().optional(),
    repo: z.url().optional(),
    visibility: z.enum(['public', 'private-case-study']).default('public'),
    status: z.enum(['live', 'in-progress', 'archived']).default('live'),
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    featured: z.boolean().default(false),
    order: z.number().default(0),
    published: z.boolean().default(false),
  }),
});

// Visual Journal: 3D renders, video turntables, UI studies, and YouTube / X embeds
const journal = defineCollection({
  loader: glob({
    base: './src/content/journal',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    kind: z.enum(['render', 'video', 'study', 'photo', 'embed']).default('study'),
    summary: z.string(),
    /** Full-color image path under /public or remote URL (e.g. R2) */
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    /** Self-hosted .mp4 / .webm loop or turntable URL */
    video: z.string().optional(),
    poster: z.string().optional(),
    /** Optional quick embed IDs (or use <YouTube /> / <Tweet /> directly in MDX body) */
    youtubeId: z.string().optional(),
    tweetUrl: z.string().optional(),
    aspect: z.enum(['16/9', '4/3', '1/1', '3/4']).default('16/9'),
    tools: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    published: z.boolean().default(false),
  }),
});

export const collections = { notes, projects, journal };
