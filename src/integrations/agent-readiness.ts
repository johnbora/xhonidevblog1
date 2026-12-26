/**
 * Astro integration: after the static build, write a Markdown twin next to
 * every page (`index.html` -> `index.md`), the page catalog used by the MCP
 * server (`/agent/catalog.json`) and `/llms.txt`.
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

import { htmlToMarkdown } from '../lib/agent/markdown.ts';
import { pathFromHtmlFile, renderLlmsTxt, sectionFor, shortTitle, sortPages, type Catalog, type CatalogPage } from '../lib/agent/catalog.ts';

async function listHtml(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listHtml(full)));
    else if (entry.name === 'index.html') out.push(full);
  }
  return out;
}

export interface AgentReadinessOptions {
  site: string;
  name: string;
  description: string;
  /** Paths that get a Markdown twin but no entry in the catalog. */
  unlisted?: readonly string[];
}

export async function buildAgentFiles(distDir: string, opts: AgentReadinessOptions): Promise<Catalog> {
  const site = opts.site.replace(/\/$/, '');
  const pages: CatalogPage[] = [];
  for (const file of await listHtml(distDir)) {
    const path = pathFromHtmlFile(relative(distDir, file));
    if (!path) continue;
    const html = await readFile(file, 'utf8');
    // Pages that only redirect have no content to mirror.
    if (/<meta\s+http-equiv="refresh"/i.test(html)) continue;
    const url = `${site}${path}`;
    const { markdown, meta } = htmlToMarkdown(html, url);
    await writeFile(join(distDir, path, 'index.md'), markdown, 'utf8');
    if (opts.unlisted?.includes(path)) continue;
    pages.push({
      path,
      url,
      markdownUrl: `${site}${path}index.md`,
      title: shortTitle(meta.title, opts.name),
      description: meta.description,
      section: sectionFor(path),
      markdown,
    });
  }
  const catalog: Catalog = {
    site,
    name: opts.name,
    description: opts.description,
    generated: new Date().toISOString(),
    pages: sortPages(pages),
  };
  await mkdir(join(distDir, 'agent'), { recursive: true });
  await writeFile(join(distDir, 'agent', 'catalog.json'), JSON.stringify(catalog), 'utf8');
  await writeFile(join(distDir, 'llms.txt'), renderLlmsTxt(catalog), 'utf8');
  return catalog;
}

export default function agentReadiness(opts: AgentReadinessOptions): AstroIntegration {
  return {
    name: 'xb-agent-readiness',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const catalog = await buildAgentFiles(fileURLToPath(dir), opts);
        logger.info(`wrote ${catalog.pages.length} Markdown pages, agent/catalog.json and llms.txt`);
      },
    },
  };
}
