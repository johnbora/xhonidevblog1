/**
 * Copies finished posts from the Obsidian vault into the site.
 *
 *   pnpm vault:publish -- --vault "C:\Users\xhoni\HQ\20_Vaults\regnum-os\20_Ventures\XhoniBora_Blog"
 *   pnpm vault:publish -- --dry-run          (print the plan, write nothing)
 *   pnpm vault:publish -- --prune            (also delete articles whose vault note is gone)
 *
 * The vault path can also come from the VAULT_DIR environment variable, or defaults
 * to the regnum-os XhoniBora_Blog folder when present on this machine.
 *
 * Reads every note in the vault's 70_Posts folder with `type: post`.
 *   post_status: ready      -> written with published: false (visible in `pnpm dev` and on previews)
 *   post_status: published  -> written with published: true
 *   idea / drafting         -> skipped
 * Output: src/content/notes/vault/<slug>.md, images in src/content/notes/vault/assets/.
 */
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { TRACK_IDS } from '../src/consts.ts';
import {
  buildArticle,
  convertBody,
  parseFrontmatter,
  readPostMeta,
  slugify,
  type PostMeta,
} from './lib/obsidian.ts';

const POSTS_FOLDER = '70_Posts';
const DEFAULT_VAULT_DIR = 'C:\\Users\\xhoni\\HQ\\20_Vaults\\regnum-os\\20_Ventures\\XhoniBora_Blog';
const SKIP_DIRS = new Set(['.obsidian', '.trash', '99_Archive', 'node_modules', '.git']);

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const vaultDir =
  option('--vault') ??
  process.env.VAULT_DIR ??
  (existsSync(DEFAULT_VAULT_DIR) ? DEFAULT_VAULT_DIR : undefined);
const dryRun = flag('--dry-run');
const prune = flag('--prune');

if (!vaultDir) {
  console.error('Set the vault path: pnpm vault:publish -- --vault "<path>"  (or VAULT_DIR=<path>)');
  process.exit(1);
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(repoRoot, 'src', 'content', 'notes', 'vault');
const assetDir = join(outDir, 'assets');
const toPosix = (p: string) => p.split(sep).join('/');

/** Every file in the vault, keyed by base name, as Obsidian's "shortest path" links expect */
async function indexVault(dir: string, index = new Map<string, string>()): Promise<Map<string, string>> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await indexVault(full, index);
    else if (!index.has(entry.name)) index.set(entry.name, full);
  }
  return index;
}

interface Post {
  file: string;
  meta: PostMeta;
  body: string;
}

const vault = resolve(vaultDir);
const files = await indexVault(vault);
const postsDir = join(vault, POSTS_FOLDER);

let postFiles: string[];
try {
  postFiles = (await readdir(postsDir)).filter((f) => f.endsWith('.md'));
} catch {
  console.error(`No ${POSTS_FOLDER} folder in ${vault}`);
  process.exit(1);
}

const posts: Post[] = [];
const errors: string[] = [];
for (const name of postFiles) {
  const file = join(postsDir, name);
  const { data, body } = parseFrontmatter(await readFile(file, 'utf-8'));
  try {
    const meta = readPostMeta(data, name);
    if (!meta) continue;
    if (meta.track && !(TRACK_IDS as readonly string[]).includes(meta.track)) {
      throw new Error(`${name}: track "${meta.track}" is not one of ${TRACK_IDS.join(', ')}`);
    }
    posts.push({ file, meta, body });
  } catch (e) {
    errors.push((e as Error).message);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `ERROR ${e}`).join('\n'));
  process.exit(1);
}

const outgoing = posts.filter((p) => p.meta.state === 'ready' || p.meta.state === 'published');

// Wikilinks resolve to a page only when the target is also leaving the vault
const linkable = new Map<string, string>();
for (const p of outgoing) {
  linkable.set(basename(p.file, '.md'), `/notes/${p.meta.slug}/`);
  linkable.set(p.meta.title, `/notes/${p.meta.slug}/`);
}

/** Vault image name -> file name under assets/, unique and URL-safe */
const assetName = (name: string) => {
  const dot = name.lastIndexOf('.');
  return `${slugify(name.slice(0, dot))}${name.slice(dot).toLowerCase()}`;
};

if (!dryRun) await mkdir(assetDir, { recursive: true });

const written = new Set<string>();
const rows: string[] = [];
let warnings = 0;

for (const post of outgoing) {
  const result = convertBody(post.body, {
    resolveLink: (target) => linkable.get(target),
    resolveImage: (name) => (files.has(name) ? assetName(name) : undefined),
  });

  const source = toPosix(relative(vault, post.file));
  const article = buildArticle(post.meta, result.markdown, source);
  const outFile = join(outDir, `${post.meta.slug}.md`);
  written.add(outFile);

  if (!dryRun) {
    await writeFile(outFile, article, 'utf-8');
    for (const img of result.images) await copyFile(files.get(img)!, join(assetDir, assetName(img)));
  }

  rows.push(`${post.meta.state.padEnd(9)} ${(post.meta.track ?? '-').padEnd(10)} ${source} -> notes/vault/${post.meta.slug}.md`);
  for (const w of result.warnings) {
    rows.push(`          WARN ${w}`);
    warnings++;
  }
}

const skipped = posts.length - outgoing.length;
console.log(rows.join('\n') || 'No posts are ready or published.');

// Articles from earlier runs whose vault note was deleted, renamed or moved back to drafting
let stale: string[] = [];
try {
  stale = (await readdir(outDir))
    .filter((f) => f.endsWith('.md'))
    .map((f) => join(outDir, f))
    .filter((f) => !written.has(f));
} catch {
  // First run, nothing there yet
}
for (const f of stale) {
  if (prune && !dryRun) await rm(f);
  console.log(`${prune ? 'removed  ' : 'stale    '} notes/vault/${basename(f)}${prune ? '' : '  (run with --prune to delete)'}`);
}

console.log(
  `\n${outgoing.length} written, ${skipped} still in idea/drafting, ${warnings} warnings${dryRun ? ' (dry run, nothing written)' : ''}.`,
);
