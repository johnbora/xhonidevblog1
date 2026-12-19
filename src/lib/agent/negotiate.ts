/**
 * Markdown content negotiation for agents.
 *
 * Pure functions only: the Vercel Routing Middleware in /middleware.ts wires
 * these to real requests, and scripts/agent.test.ts exercises them directly.
 */

export const MARKDOWN_TYPE = 'text/markdown; charset=utf-8';

interface MediaRange {
  type: string;
  q: number;
}

/** Parse an HTTP Accept header into media ranges with q-values (RFC 9110 §12.5.1). */
export function parseAccept(header: string | null | undefined): MediaRange[] {
  if (!header) return [];
  return header
    .split(',')
    .map((part) => {
      const [rawType, ...params] = part.trim().split(';');
      let q = 1;
      for (const p of params) {
        const [k, v] = p.trim().split('=');
        if (k?.toLowerCase() === 'q') {
          const n = Number(v);
          q = Number.isFinite(n) ? Math.min(Math.max(n, 0), 1) : 0;
        }
      }
      return { type: (rawType ?? '').trim().toLowerCase(), q };
    })
    .filter((r) => r.type.length > 0);
}

function qualityFor(ranges: MediaRange[], type: string): number {
  const [major] = type.split('/');
  const exact = ranges.find((r) => r.type === type);
  if (exact) return exact.q;
  const partial = ranges.find((r) => r.type === `${major}/*`);
  if (partial) return partial.q;
  const any = ranges.find((r) => r.type === '*/*');
  return any ? any.q : 0;
}

/**
 * True when the client explicitly asks for Markdown and ranks it at least as
 * high as HTML. A bare wildcard never selects Markdown, so browsers keep HTML.
 */
export function prefersMarkdown(header: string | null | undefined): boolean {
  const ranges = parseAccept(header);
  const md = ranges.find((r) => r.type === 'text/markdown' || r.type === 'text/x-markdown');
  if (!md || md.q <= 0) return false;
  return md.q >= qualityFor(ranges, 'text/html');
}

/**
 * Map a page path to its build-time Markdown twin.
 * `/` -> `/index.md`, `/notes/x/` and `/notes/x` -> `/notes/x/index.md`.
 * Returns null for paths that cannot be pages (dot segments, file extensions).
 */
export function markdownPathFor(pathname: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (!path.startsWith('/')) return null;
  const segments = path.split('/').filter(Boolean);
  if (segments.some((s) => s === '.' || s === '..' || s.includes('\\'))) return null;
  const last = segments.at(-1);
  if (last && last.includes('.')) return null;
  return segments.length === 0 ? '/index.md' : `/${segments.join('/')}/index.md`;
}

/** Markdown body for a missing page, served with HTTP 404. */
export function notFoundMarkdown(pathname: string, origin: string): string {
  const safePath = pathname.replace(/`/g, '');
  return [
    '# 404 Not Found',
    '',
    `No page exists at \`${safePath}\` on ${new URL(origin).host}. The address may be mistyped, or the page was moved or removed.`,
    '',
    'Places to continue:',
    '',
    `- [llms.txt: index of every page, with Markdown links](${origin}/llms.txt)`,
    `- [Sitemap](${origin}/sitemap-index.xml)`,
    `- [Home](${origin}/)`,
    `- [MCP server documentation](${origin}/mcp/)`,
    '',
  ].join('\n');
}

export function markdownHeaders(extra: Record<string, string> = {}): Headers {
  return new Headers({
    'Content-Type': MARKDOWN_TYPE,
    Vary: 'Accept',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  });
}

export interface NegotiateDeps {
  /** Fetches a same-origin asset, such as `/index.md`. */
  fetchAsset: (url: URL) => Promise<Response>;
}

/**
 * Serve the Markdown twin of a page when the client asks for Markdown.
 * Returns undefined to let the platform serve the request unchanged.
 */
export async function negotiateMarkdown(request: Request, deps: NegotiateDeps): Promise<Response | undefined> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return undefined;
  if (!prefersMarkdown(request.headers.get('accept'))) return undefined;

  const url = new URL(request.url);
  const mdPath = markdownPathFor(url.pathname);
  const head = request.method === 'HEAD';

  if (mdPath) {
    const res = await deps.fetchAsset(new URL(mdPath, url.origin));
    if (res.ok) {
      const body = await res.text();
      return new Response(head ? null : body, {
        status: 200,
        headers: markdownHeaders({
          'Cache-Control': 'public, max-age=0, must-revalidate',
          Link: `<${url.origin}${url.pathname}>; rel="canonical"`,
        }),
      });
    }
  }

  return new Response(head ? null : notFoundMarkdown(url.pathname, url.origin), {
    status: 404,
    headers: markdownHeaders({ 'Cache-Control': 'no-store' }),
  });
}
