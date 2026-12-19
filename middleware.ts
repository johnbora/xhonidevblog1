/**
 * Vercel Routing Middleware (framework-agnostic, runs before the CDN cache).
 *
 * - Accept: text/markdown on any page -> the page's Markdown twin, Vary: Accept.
 * - Accept: text/markdown on a missing page -> HTTP 404 with a Markdown body.
 * - POST /mcp/ -> read-only MCP server (Streamable HTTP).
 * Everything else falls through to the static build untouched.
 */
import { routeAgentRequest, SUBREQUEST_HEADER } from './src/lib/agent/router.ts';

export const config = {
  // Vercel compiles each .ts file on its own; tsconfig's
  // rewriteRelativeImportExtensions turns the `.ts` import specifiers into `.js`.
  runtime: 'nodejs',
  // Skip static assets: build chunks, fonts and any path with a file extension.
  matcher: ['/((?!_astro/|fonts/|.*\\..*).*)', '/.well-known/mcp/server-card.json', '/.well-known/ai-catalog.json'],
};

export default function middleware(request: Request): Promise<Response | undefined> {
  // Same-origin subrequests keep the caller's cookie so protected preview
  // deployments answer them too.
  const cookie = request.headers.get('cookie');
  return routeAgentRequest(request, {
    fetchAsset: (url) =>
      fetch(url, { headers: { accept: '*/*', [SUBREQUEST_HEADER]: '1', ...(cookie ? { cookie } : {}) } }),
    allowedOrigins: ['https://xhonibora.com', 'https://www.xhonibora.com'],
  });
}
