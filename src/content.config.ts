import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { PILLAR_IDS, TRACK_IDS } from './consts';

// Operating companies, brokerages, and studios ("Where I've Been")
const companies = defineCollection({
  loader: glob({
    base: './src/content/companies',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    name: z.string(),
    code: z.string(),
    role: z.string(),
    industry: z.string(),
    stage: z.enum(['OPERATING', 'ROLLOUT', 'BUILD', 'ARCHIVE']),
    summary: z.string(),
    /** Planned or live custom domain displayed as plain text */
    plannedDomain: z.string().optional(),
    /** Working live endpoint (Vercel preview, GH Pages, or live custom domain) */
    liveUrl: z.url().optional(),
    /** Optional secondary working endpoint */
    secondaryUrl: z.url().optional(),
    secondaryLabel: z.string().optional(),
    /** Cross-references to System dossier slugs in `projects` */
    systems: z.array(z.string()).default([]),
    /** Cross-references to interactive Specimen IDs (`rcd3`, `3d`, `term`) */
    specimens: z.array(z.string()).default([]),
    order: z.number().default(0),
  }),
});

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
    /** Whose work it is about. Its picture stands above a text that opens without one. */
    company: reference('companies').optional(),
    tags: z.array(z.string()).default([]),
    cipherSeries: z.string().optional(),
    cipherBigram: z.string().optional(),
    cipherPos: z.number().int().optional(),
    cipherTotal: z.number().int().optional(),
    specimenId: z.string().optional(),
    vaultSource: z.string().optional(),
  }),
});

// Proof-of-Work System Ledger
const projects = defineCollection({
  loader: glob({
    base: './src/content/projects',
    pattern: '**/*.{md,mdx}',
  }),
  schema: z.object({
    title: z.string(),
    docCode: z.string().optional(),
    /** Parent Company record slug in `companies` */
    company: z.string().optional(),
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

// One record for each named year of the site. The body is the thesis of the year.
const years = defineCollection({
  loader: glob({
    base: './src/content/years',
    pattern: '*.md',
  }),
  schema: z.object({
    year: z.number().int(),
    /** In the form "The Year of ...". */
    name: z.string().startsWith('The Year of '),
    /** The question of the year, in one sentence. */
    question: z.string().optional(),
    summary: z.string(),
    /** The site as it looked that year, kept at its own address. */
    keptAt: z.url().optional(),
    /** Twelve monthly themes, January first. */
    months: z.array(z.string()).length(12).optional(),
    published: z.boolean().default(false),
  }),
});

export const collections = { companies, notes, projects, journal, years };
