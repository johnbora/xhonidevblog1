/**
 * Vercel Routing Middleware (framework-agnostic, runs before the CDN cache).
 *
 * - Accept: text/markdown on any page -> the page's Markdown twin, Vary: Accept.
 * - Accept: text/markdown on a missing page -> HTTP 404 with a Markdown body.
 * - POST /mcp/ -> read-only MCP server (Streamable HTTP).
 * Everything else falls through to the static build untouched.
 */
import { routeAgentRequest } from './src/lib/agent/router.ts';

export const config = {
  // Edge runtime: Vercel bundles edge middleware with all of its imports.
  // The Node runtime loads middleware unbundled and cannot resolve the .ts imports.
  runtime: 'edge',
  // Skip static assets: build chunks, fonts and any path with a file extension.
  matcher: ['/((?!_astro/|fonts/|.*\\..*).*)'],
};

export default function middleware(request: Request): Promise<Response | undefined> {
  // Same-origin subrequests keep the caller's cookie so protected preview
  // deployments answer them too.
  const cookie = request.headers.get('cookie');
  return routeAgentRequest(request, {
    fetchAsset: (url) => fetch(url, { headers: { accept: '*/*', ...(cookie ? { cookie } : {}) } }),
    allowedOrigins: ['https://xhonibora.com', 'https://www.xhonibora.com'],
  });
}
