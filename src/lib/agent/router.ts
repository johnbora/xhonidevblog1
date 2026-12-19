/**
 * Request router used by the Vercel Routing Middleware (/middleware.ts).
 * Returns a Response to answer the request here, or undefined to let Vercel
 * serve the static build unchanged.
 */
import type { Catalog } from './catalog.ts';
import { handleMcp } from './mcp.ts';
import { negotiateMarkdown } from './negotiate.ts';

export const MCP_PATHS = new Set(['/mcp', '/mcp/']);

export interface RouterDeps {
  fetchAsset: (url: URL) => Promise<Response>;
  allowedOrigins?: string[];
}

function wantsEventStreamOnly(request: Request): boolean {
  const accept = request.headers.get('accept') ?? '';
  return accept.includes('text/event-stream') && !accept.includes('text/html');
}

export async function routeAgentRequest(request: Request, deps: RouterDeps): Promise<Response | undefined> {
  const url = new URL(request.url);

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
