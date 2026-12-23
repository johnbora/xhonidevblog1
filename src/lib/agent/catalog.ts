/**
 * The page catalog shared by llms.txt and the MCP server.
 * Written to dist/agent/catalog.json at build time.
 */

export interface CatalogPage {
  /** Site path with trailing slash, such as `/notes/x/`. */
  path: string;
  url: string;
  markdownUrl: string;
  title: string;
  description: string;
  section: string;
  markdown: string;
}

export interface Catalog {
  site: string;
  name: string;
  description: string;
  generated: string;
  pages: CatalogPage[];
}

const SECTIONS: Record<string, string> = {
  '': 'Home',
  method: 'Method',
  about: 'About',
  years: 'Years',
  contact: 'Contact',
  privacy: 'Privacy',
  mcp: 'MCP Server',
  experience: 'Companies',
  companies: 'Companies',
  portfolio: 'System Ledger',
  notes: 'Journal',
  journal: 'Media Archive',
  tracks: 'DevOps Tracks',
  links: 'Live Endpoints',
};

export function sectionFor(path: string): string {
  const first = path.split('/').filter(Boolean)[0] ?? '';
  return SECTIONS[first] ?? 'Other';
}

/** `dist/notes/x/index.html` relative path -> `/notes/x/`. */
export function pathFromHtmlFile(relative: string): string | null {
  const norm = relative.replace(/\\/g, '/');
  if (norm === 'index.html') return '/';
  if (!norm.endsWith('/index.html')) return null;
  return `/${norm.slice(0, -'index.html'.length)}`;
}

/** Strip a trailing ` · Brand` suffix from a <title>. */
export function shortTitle(title: string, brand: string): string {
  const suffix = ` · ${brand}`;
  return title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
}

const SECTION_ORDER = ['Home', 'Method', 'About', 'Years', 'Companies', 'System Ledger', 'Journal', 'Media Archive', 'DevOps Tracks', 'Live Endpoints', 'MCP Server', 'Contact', 'Privacy', 'Other'];

export function sortPages(pages: CatalogPage[]): CatalogPage[] {
  return [...pages].sort((a, b) => {
    const s = SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section);
    if (s !== 0) return s;
    // Section index pages first, then alphabetical by path.
    const depth = a.path.split('/').length - b.path.split('/').length;
    return depth !== 0 ? depth : a.path.localeCompare(b.path);
  });
}

/** Render llms.txt following https://llmstxt.org/ (H1, blockquote, H2 file lists). */
export function renderLlmsTxt(catalog: Catalog): string {
  const lines: string[] = [
    `# ${catalog.name}`,
    '',
    `> ${catalog.description}`,
    '',
    'Every page on this site has a Markdown version. Request any page URL with the header `Accept: text/markdown`, or open the `.md` link listed below. A read-only MCP server exposes the same pages as tools.',
    '',
  ];
  const groups = new Map<string, CatalogPage[]>();
  for (const page of sortPages(catalog.pages)) {
    const key = page.section === 'Other' ? 'Optional' : page.section;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(page);
  }
  for (const [section, pages] of groups) {
    lines.push(`## ${section}`, '');
    for (const p of pages) {
      lines.push(`- [${p.title}](${p.markdownUrl})${p.description ? `: ${p.description}` : ''}`);
    }
    lines.push('');
  }
  lines.push(
    '## Agent endpoints',
    '',
    `- [MCP server documentation](${catalog.site}/mcp/index.md): Streamable HTTP endpoint at ${catalog.site}/mcp/ with tools list_pages, get_page and search_site`,
    `- [MCP server card](${catalog.site}/mcp/server-card): connection metadata for MCP clients`,
    `- [AI catalog](${catalog.site}/.well-known/ai-catalog.json): domain-level discovery document`,
    `- [Sitemap](${catalog.site}/sitemap-index.xml): every HTML page`,
    `- [RSS](${catalog.site}/rss.xml): essays and notes feed`,
    '',
  );
  return lines.join('\n');
}

export interface SearchHit {
  path: string;
  title: string;
  url: string;
  markdownUrl: string;
  score: number;
  snippet: string;
}

function snippetAround(text: string, term: string): string {
  const flat = text.replace(/\s+/g, ' ');
  const i = flat.toLowerCase().indexOf(term);
  if (i < 0) return flat.slice(0, 200);
  const start = Math.max(0, i - 80);
  return `${start > 0 ? '…' : ''}${flat.slice(start, i + 160)}…`;
}

/** Simple term-frequency search over title, description and body. */
export function searchCatalog(pages: CatalogPage[], query: string, limit = 5): SearchHit[] {
  const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  if (terms.length === 0) return [];
  const count = (hay: string, t: string) => hay.split(t).length - 1;
  return pages
    .map((p) => {
      const title = p.title.toLowerCase();
      const desc = p.description.toLowerCase();
      const body = p.markdown.toLowerCase();
      let score = 0;
      for (const t of terms) score += count(title, t) * 5 + count(desc, t) * 3 + Math.min(count(body, t), 20);
      return { page: p, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.page.path.localeCompare(b.page.path))
    .slice(0, Math.max(1, Math.min(limit, 20)))
    .map(({ page, score }) => ({
      path: page.path,
      title: page.title,
      url: page.url,
      markdownUrl: page.markdownUrl,
      score,
      snippet: snippetAround(page.markdown.replace(/^---[\s\S]*?---\s*/, ''), terms[0]!),
    }));
}
