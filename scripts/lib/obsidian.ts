/**
 * Obsidian vault note -> Astro article conversion.
 *
 * Pure functions only: no file system access here, so every rule can be unit
 * tested (see obsidian.test.ts). scripts/vault-publish.ts does the I/O.
 *
 * The vault is "C:\Users\xhoni\HQ\20_Vaults\regnum-os\20_Ventures\XhoniBora_Blog". Its rules for
 * post frontmatter live in the vault at 90_System/Publishing to the Blog.md.
 */

export type FrontmatterValue = string | string[];
export type Frontmatter = Record<string, FrontmatterValue>;

/** Post states in the vault. Only `ready` and `published` leave the vault. */
export const POST_STATES = ['idea', 'drafting', 'ready', 'published'] as const;
export type PostState = (typeof POST_STATES)[number];

/** Callout types that are study scaffolding, never published */
export const PRIVATE_CALLOUTS = new Set(['check', 'ship', 'todo', 'private', 'question', 'post']);

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg)$/i;

// ---------------------------------------------------------------------------
// Frontmatter
// ---------------------------------------------------------------------------

function unquote(raw: string): string {
  const v = raw.trim();
  if (v.length >= 2 && v[0] === '"' && v.at(-1) === '"') {
    try {
      return JSON.parse(v) as string;
    } catch {
      return v.slice(1, -1);
    }
  }
  if (v.length >= 2 && v[0] === "'" && v.at(-1) === "'") return v.slice(1, -1).replaceAll("''", "'");
  return v;
}

/**
 * Reads the YAML block at the top of a note. Handles what Obsidian's
 * Properties panel writes: `key: value`, quoted strings, inline `[a, b]`
 * lists and indented `- item` lists. Nested maps are not supported.
 */
export function parseFrontmatter(source: string): { data: Frontmatter; body: string } {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) return { data: {}, body: text };

  const data: Frontmatter = {};
  let listKey: string | null = null;

  for (const line of match[1].split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;

    const item = line.match(/^\s+-\s*(.*)$/) ?? line.match(/^-\s+(.*)$/);
    if (item && listKey) {
      (data[listKey] as string[]).push(unquote(item[1]));
      continue;
    }

    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, rawValue] = kv;
    const value = rawValue.trim();

    if (value === '') {
      data[key] = [];
      listKey = key;
    } else if (value.startsWith('[') && value.endsWith(']')) {
      data[key] = value
        .slice(1, -1)
        .split(',')
        .map((s) => unquote(s))
        .filter(Boolean);
      listKey = null;
    } else {
      data[key] = unquote(value);
      listKey = null;
    }
  }

  return { data, body: text.slice(match[0].length) };
}

export function getString(data: Frontmatter, key: string): string | undefined {
  const v = data[key];
  if (Array.isArray(v)) return undefined;
  return v === undefined || v === '' ? undefined : v;
}

export function getList(data: Frontmatter, key: string): string[] {
  const v = data[key];
  if (v === undefined || v === '') return [];
  return Array.isArray(v) ? v : [v];
}

/** Writes frontmatter back out. Strings go through JSON.stringify, which is valid YAML. */
export function stringifyFrontmatter(data: Record<string, string | boolean | string[] | undefined>): string {
  const lines = ['---'];
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      lines.push(`${key}: [${value.map((v) => JSON.stringify(v)).join(', ')}]`);
    } else if (typeof value === 'boolean') {
      lines.push(`${key}: ${value}`);
    } else {
      lines.push(`${key}: ${JSON.stringify(value)}`);
    }
  }
  lines.push('---');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** "S3 + CloudFront: First Deploy" -> "s3-cloudfront-first-deploy" */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/[\s-]+/g, '-');
}

/** Same rule Astro uses for heading ids, close enough for #anchors */
export function headingAnchor(heading: string): string {
  return heading
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');
}

// ---------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------

export interface ConvertContext {
  /** Returns a site URL for a wikilink target, or undefined to render plain text */
  resolveLink: (target: string) => string | undefined;
  /** Returns the output file name for an embedded image, or undefined if missing */
  resolveImage: (name: string) => string | undefined;
}

export interface ConvertResult {
  markdown: string;
  /** Images referenced, as vault names, in order of first use */
  images: string[];
  /** Problems worth printing: missing images, dropped note embeds */
  warnings: string[];
}

/**
 * Splits markdown into code and prose segments so transforms never touch
 * fenced blocks or inline code.
 */
function splitCode(md: string): { code: boolean; text: string }[] {
  const parts: { code: boolean; text: string }[] = [];
  const re = /(^```[^\n]*\n[\s\S]*?^```[^\n]*$|^~~~[^\n]*\n[\s\S]*?^~~~[^\n]*$|`[^`\n]+`)/gm;
  let last = 0;
  for (const m of md.matchAll(re)) {
    if (m.index > last) parts.push({ code: false, text: md.slice(last, m.index) });
    parts.push({ code: true, text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < md.length) parts.push({ code: false, text: md.slice(last) });
  return parts;
}

/**
 * Drops %% private comments %%. Runs on the whole note before it is split into
 * code and prose, so a comment that holds code goes in one piece. A %% inside
 * code that is not in a comment stays. A comment that is never closed hides the
 * rest of the note, so nothing private gets out.
 */
function dropComments(md: string, result: ConvertResult): string {
  const fence = '^```[^\\n]*\\n[\\s\\S]*?^```[^\\n]*$|^~~~[^\\n]*\\n[\\s\\S]*?^~~~[^\\n]*$';
  const inline = '`[^`\\n]+`';
  const re = new RegExp(`(${fence}|${inline})|%%(?:${fence}|${inline}|(?!%%)[\\s\\S])*(%%)?`, 'gm');
  return md.replace(re, (_m, code: string | undefined, end: string | undefined) => {
    if (code !== undefined) return code;
    if (!end) result.warnings.push('A %% comment is never closed, so everything after it was left out');
    return '';
  });
}

/** Drops Obsidian-only code blocks (Bases, Dataview queries) */
function dropQueryBlocks(md: string): string {
  return md.replace(/^```(base|dataview|dataviewjs|query)\n[\s\S]*?^```\s*$\n?/gm, '');
}

/**
 * `> [!type]- Title` becomes `> **Title**`. Private callouts (self-tests,
 * ship checks) are removed with their whole body.
 */
export function convertCallouts(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i].match(/^>\s*\[!([\w-]+)\][+-]?\s*(.*)$/);
    if (!head) {
      out.push(lines[i]);
      continue;
    }
    const type = head[1].toLowerCase();
    let j = i + 1;
    while (j < lines.length && lines[j].startsWith('>')) j++;

    if (PRIVATE_CALLOUTS.has(type)) {
      // Swallow one trailing blank line so removed blocks leave no gap
      if (lines[j] === '' && out.at(-1) === '') j++;
      i = j - 1;
      continue;
    }

    const title = head[2].trim() || type[0].toUpperCase() + type.slice(1);
    out.push(`> **${title}**`);
    if (j > i + 1) out.push('>');
    for (let k = i + 1; k < j; k++) out.push(lines[k]);
    i = j - 1;
  }
  return out.join('\n');
}

function convertProse(text: string, ctx: ConvertContext, result: ConvertResult): string {
  let s = text;

  // ![[image.png|420]] and ![[Other note]]
  s = s.replace(/!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_m, rawName: string, opt?: string) => {
    const name = rawName.trim();
    if (!IMAGE_EXT.test(name)) {
      result.warnings.push(`Dropped note embed ![[${name}]]; paste the text in instead`);
      return '';
    }
    const file = ctx.resolveImage(name);
    if (!file) {
      result.warnings.push(`Missing image ${name}`);
      return '';
    }
    if (!result.images.includes(name)) result.images.push(name);
    // A pipe value that is only a size (420 or 420x300) is not alt text
    const alt = opt && !/^\d+(x\d+)?$/.test(opt.trim()) ? opt.trim() : name.replace(IMAGE_EXT, '');
    return `![${alt}](./assets/${file})`;
  });

  // [[Note]], [[Note|text]], [[Note#Heading|text]]
  s = s.replace(/\[\[([^\]|#]*)(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]/g, (_m, rawTarget: string, heading?: string, alias?: string) => {
    const target = rawTarget.trim();
    const label = alias?.trim() || (target ? target : heading?.trim()) || '';
    const href = target ? ctx.resolveLink(target) : '';
    if (href === undefined) return label;
    const anchor = heading ? `#${headingAnchor(heading)}` : '';
    return `[${label}](${href}${anchor})`;
  });

  // ==highlight==
  s = s.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');

  return s;
}

/** The site prints the title from frontmatter, so a leading `# Title` would show twice */
function dropLeadingTitle(md: string): string {
  return md.replace(/^\s*# [^\n]*\n?/, '');
}

/** Converts an Obsidian note body to plain markdown Astro can render */
export function convertBody(body: string, ctx: ConvertContext): ConvertResult {
  const result: ConvertResult = { markdown: '', images: [], warnings: [] };
  const cleaned = convertCallouts(dropQueryBlocks(dropLeadingTitle(dropComments(body, result))));
  result.markdown = splitCode(cleaned)
    .map((p) => (p.code ? p.text : convertProse(p.text, ctx, result)))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return result;
}

// ---------------------------------------------------------------------------
// Whole note
// ---------------------------------------------------------------------------

export interface PostMeta {
  title: string;
  slug: string;
  state: PostState;
  track?: string;
  /** Company record id; its picture stands above the text */
  company?: string;
  description?: string;
  kicker?: string;
  pubDate: string;
  updatedDate?: string;
  tags: string[];
  featured: boolean;
}

/**
 * Reads post metadata from vault frontmatter. Returns null for notes that are
 * not posts. Throws when a post is missing something the site needs.
 */
export function readPostMeta(data: Frontmatter, fileName: string): PostMeta | null {
  if (getString(data, 'type') !== 'post') return null;

  const state = (getString(data, 'post_status') ?? 'idea') as PostState;
  if (!POST_STATES.includes(state)) {
    throw new Error(`${fileName}: post_status "${state}" is not one of ${POST_STATES.join(', ')}`);
  }

  const title = getString(data, 'title') ?? fileName.replace(/\.md$/i, '');
  const pubDate = getString(data, 'pubDate') ?? getString(data, 'created');
  if ((state === 'ready' || state === 'published') && !pubDate) {
    throw new Error(`${fileName}: set pubDate before moving to ${state}`);
  }

  // Vault tags are namespaced (type/post, track/aws, topic/iam). Only topics are public.
  const tags = getList(data, 'tags')
    .filter((t) => t.startsWith('topic/'))
    .map((t) => t.slice('topic/'.length));

  return {
    title,
    slug: getString(data, 'slug') ?? slugify(title),
    state,
    track: getString(data, 'track'),
    company: getString(data, 'company'),
    description: getString(data, 'description'),
    kicker: getString(data, 'kicker'),
    pubDate: pubDate ?? '',
    updatedDate: getString(data, 'updatedDate'),
    tags,
    featured: getString(data, 'featured') === 'true',
  };
}

/** Builds the article file Astro reads from src/content/notes/vault/ */
export function buildArticle(meta: PostMeta, markdown: string, vaultSource: string): string {
  const fm = stringifyFrontmatter({
    title: meta.title,
    description: meta.description,
    kicker: meta.kicker,
    pubDate: meta.pubDate,
    updatedDate: meta.updatedDate,
    slug: meta.slug,
    track: meta.track,
    company: meta.company,
    tags: meta.tags.length ? meta.tags : undefined,
    featured: meta.featured || undefined,
    published: meta.state === 'published',
    vaultSource,
  });
  return `${fm}\n\n<!-- Generated by pnpm vault:publish. Edit the vault note, not this file. -->\n\n${markdown}\n`;
}
