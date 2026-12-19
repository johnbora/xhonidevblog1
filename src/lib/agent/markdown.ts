/**
 * Build-time HTML -> Markdown conversion for the agent-facing twins of each page.
 * Runs in Node after `astro build` (see src/integrations/agent-readiness.ts).
 */
import TurndownService from 'turndown';
import { tables, strikethrough } from 'turndown-plugin-gfm';

export interface PageMeta {
  title: string;
  description: string;
  canonical: string;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, 'i'));
  return m ? decodeEntities(m[1] ?? m[2] ?? '') : undefined;
}

export function extractMeta(html: string, fallbackUrl: string): PageMeta {
  const title = decodeEntities(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? '');
  const descTag = html.match(/<meta\s+name="description"[^>]*>/i)?.[0] ?? '';
  const canonTag = html.match(/<link\s+rel="canonical"[^>]*>/i)?.[0] ?? '';
  return {
    title,
    description: attr(descTag, 'content') ?? '',
    canonical: attr(canonTag, 'href') ?? fallbackUrl,
  };
}

/** The page's <main> element, or <body> when a page has no <main>. */
export function extractMain(html: string): string {
  const main = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i)?.[1];
  if (main) return main;
  return html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
}

function absolutize(href: string, base: string): string {
  try {
    return new URL(href, base).href;
  } catch {
    return href;
  }
}

function createTurndown(baseUrl: string): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '_',
  });
  td.use([tables, strikethrough]);
  // Interactive chrome and decorative nodes carry no readable content.
  td.remove(['script', 'style', 'noscript', 'template', 'canvas', 'button', 'form', 'input', 'select', 'textarea', 'iframe', 'video', 'audio']);
  td.addRule('svg', {
    filter: (node) => node.nodeName.toLowerCase() === 'svg',
    replacement: () => '',
  });
  td.addRule('ariaHidden', {
    filter: (node) => (node as HTMLElement).getAttribute?.('aria-hidden') === 'true',
    replacement: () => '',
  });
  td.addRule('absoluteLinks', {
    filter: (node) => node.nodeName === 'A' && Boolean((node as HTMLElement).getAttribute('href')),
    replacement: (content, node) => {
      const text = content.trim();
      const href = (node as HTMLElement).getAttribute('href') ?? '';
      if (!text) return '';
      if (href.startsWith('#')) return text;
      return `[${text.replace(/\n+/g, ' ')}](${absolutize(href, baseUrl)})`;
    },
  });
  td.addRule('images', {
    filter: 'img',
    replacement: (_content, node) => {
      const el = node as HTMLElement;
      const alt = (el.getAttribute('alt') ?? '').trim();
      const src = el.getAttribute('src');
      if (!alt || !src) return '';
      return `![${alt}](${absolutize(src, baseUrl)})`;
    },
  });
  return td;
}

function tidy(md: string): string {
  return md
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function yamlString(s: string): string {
  return JSON.stringify(s);
}

/** Convert a built HTML page to Markdown with a short YAML front matter block. */
export function htmlToMarkdown(html: string, pageUrl: string): { markdown: string; meta: PageMeta } {
  const meta = extractMeta(html, pageUrl);
  const td = createTurndown(pageUrl);
  let body = tidy(td.turndown(extractMain(html)));
  if (!/^# /m.test(body) && meta.title) body = `# ${meta.title}\n\n${body}`;
  const front = [
    '---',
    `title: ${yamlString(meta.title)}`,
    ...(meta.description ? [`description: ${yamlString(meta.description)}`] : []),
    `url: ${yamlString(meta.canonical)}`,
    '---',
  ].join('\n');
  return { markdown: `${front}\n\n${body}\n`, meta };
}
