import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { PILLAR_IDS, TRACK_IDS } from './consts';

// Engineering notes, 3500-5000w Proof-of-Work essays, and Two-Letter Cipher Ring series
const notes = defineCollection({
  loader: glob({
    base: './src/content/notes',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    kicker: z.string().optional(),
    featured: z.boolean().default(false),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    published: z.boolean().default(false),
    track: z.enum(TRACK_IDS).optional(),
    tags: z.array(z.string()).default([]),
    /** Optional Two-Letter Ring Cipher metadata (e.g. INTERREGNUM, CHUBBYCHERRY, PLEROMA, ROSECLOUD) */
    cipherSeries: z.string().optional(),
    cipherBigram: z.string().optional(),
    cipherPos: z.number().int().optional(),
    cipherTotal: z.number().int().optional(),
    /** Optional live specimen ID linked from this essay */
    specimenId: z.string().optional(),
    /** Vault note path written by `pnpm vault:publish` */
    vaultSource: z.string().optional(),
  }),
});

// Proof-of-Work Project Ledger
const projects = defineCollection({
  loader: glob({
    base: './src/content/projects',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    docCode: z.string().optional(),
    subtitle: z.string().optional(),
    description: z.string(),
    pillar: z.enum(PILLAR_IDS).default('production'),
    year: z.number().int(),
    role: z.string().optional(),
    impact: z.string().optional(),
    stack: z.array(z.string()).default([]),
    url: z.url().optional(),
    repo: z.url().optional(),
    specimenId: z.string().optional(),
    visibility: z.enum(['public', 'private-case-study']).default('public'),
    status: z.enum(['live', 'in-progress', 'archived']).default('live'),
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    featured: z.boolean().default(false),
    order: z.number().default(0),
    published: z.boolean().default(false),
  }),
});

// Visual Media Archive (strictly real renders, posters, videos, or YouTube/X embeds)
const journal = defineCollection({
  loader: glob({
    base: './src/content/journal',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    kind: z.enum(['render', 'video', 'study', 'photo', 'embed']).default('render'),
    summary: z.string(),
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    video: z.string().optional(),
    poster: z.string().optional(),
    youtubeId: z.string().optional(),
    tweetUrl: z.string().optional(),
    aspect: z.enum(['16/9', '4/3', '1/1', '3/4']).default('16/9'),
    tools: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    published: z.boolean().default(false),
  }),
});

export const collections = { notes, projects, journal };
