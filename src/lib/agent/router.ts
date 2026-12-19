/**
 * Request router used by the Vercel Routing Middleware (/middleware.ts).
 * Returns a Response to answer the request here, or undefined to let Vercel
 * serve the static build unchanged.
 */
import type { Catalog } from './catalog.ts';
import { handleMcp } from './mcp.ts';
import { negotiateMarkdown } from './negotiate.ts';

export const MCP_PATHS = new Set(['/mcp', '/mcp/']);

/**
 * Discovery documents with their registered media types. Vercel does not apply
 * vercel.json header rules under /.well-known/, so the middleware sets them.
 */
export const WELL_KNOWN_TYPES: Record<string, string> = {
  '/.well-known/mcp/server-card.json': 'application/mcp-server-card+json',
  '/.well-known/ai-catalog.json': 'application/ai-catalog+json',
};

export interface RouterDeps {
  fetchAsset: (url: URL) => Promise<Response>;
  allowedOrigins?: string[];
}

function wantsEventStreamOnly(request: Request): boolean {
  const accept = request.headers.get('accept') ?? '';
  return accept.includes('text/event-stream') && !accept.includes('text/html');
}

/** Marks the middleware's own same-origin asset fetches so they pass straight through. */
export const SUBREQUEST_HEADER = 'x-xb-agent-subrequest';

export async function routeAgentRequest(request: Request, deps: RouterDeps): Promise<Response | undefined> {
  if (request.headers.get(SUBREQUEST_HEADER) === '1') return undefined;
  const url = new URL(request.url);

  const wellKnownType = WELL_KNOWN_TYPES[url.pathname];
  if (wellKnownType && (request.method === 'GET' || request.method === 'HEAD')) {
    const res = await deps.fetchAsset(url);
    if (!res.ok) return undefined;
    return new Response(request.method === 'HEAD' ? null : await res.text(), {
      status: 200,
      headers: {
        'Content-Type': wellKnownType,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (MCP_PATHS.has(url.pathname)) {
    // GET with an HTML Accept header is a person or agent reading the docs page.
    const isProtocolTraffic =
      request.method !== 'GET' && request.method !== 'HEAD' ? true : wantsEventStreamOnly(request);
    if (isProtocolTraffic) {
      return handleMcp(request, {
        allowedOrigins: deps.allowedOrigins,
        loadCatalog: async () => {
          const res = await deps.fetchAsset(new URL('/agent/catalog.json', url.origin));
          if (!res.ok) throw new Error(`catalog fetch failed: ${res.status}`);
          return (await res.json()) as Catalog;
        },
      });
    }
  }

  return negotiateMarkdown(request, { fetchAsset: deps.fetchAsset });
}
