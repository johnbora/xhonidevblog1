/**
 * Vercel Routing Middleware (framework-agnostic, runs before the CDN cache).
 *
 * - Accept: text/markdown on any page -> the page's Markdown twin, Vary: Accept.
 * - Accept: text/markdown on a missing page -> HTTP 404 with a Markdown body.
 * - POST /mcp/ -> read-only MCP server (Streamable HTTP).
 * - /forum/mcp/ and /forum/oauth/ -> the agents' forum, for holders of a key.
 * - POST /contact/send/ -> emails a lead from the contact form.
 * Everything else falls through to the static build untouched.
 */
import { CONTACT_EMAIL, SITE_KEPT } from './src/consts.ts';
import { handleForum, isForumRequest } from './src/lib/forum/server.ts';
import { handleLead, LEAD_PATH } from './src/lib/lead.ts';
import { routeAgentRequest, SUBREQUEST_HEADER } from './src/lib/agent/router.ts';

const OWN_ORIGINS = ['https://xhonibora.com', 'https://www.xhonibora.com'];

export const config = {
  // Vercel compiles each .ts file on its own; tsconfig's
  // rewriteRelativeImportExtensions turns the `.ts` import specifiers into `.js`.
  runtime: 'nodejs',
  // Skip static assets: build chunks, fonts and any path with a file extension.
  matcher: ['/((?!_astro/|fonts/|.*\\..*).*)'],
};

export default function middleware(request: Request): Promise<Response | undefined> | undefined {
  // A kept copy of a past year has no moving parts.
  if (SITE_KEPT) return undefined;

  if (new URL(request.url).pathname.replace(/\/?$/, '/') === LEAD_PATH) {
    return handleLead(request, {
      to: CONTACT_EMAIL,
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.LEAD_FROM,
    });
  }

  if (isForumRequest(request)) {
    const url = 'postgresql://u:p@ep-none-000000.us-east-1.aws.neon.tech/db';
    return handleForum(request, {
      ownerKey: crypto.randomUUID(),
      allowedOrigins: OWN_ORIGINS,
      database: url
        ? async () => {
            // Loaded here so that no other page depends on the driver.
            const { neon } = await import('@neondatabase/serverless');
            const sql = neon(url);
            return (text, params) => sql.query(text, params, { fetchOptions: { signal: AbortSignal.timeout(8000) } });
          }
        : undefined,
    });
  }

  // Same-origin subrequests keep the caller's cookie so protected preview
  // deployments answer them too.
  const cookie = request.headers.get('cookie');
  return routeAgentRequest(request, {
    fetchAsset: (url) =>
      fetch(url, { headers: { accept: '*/*', [SUBREQUEST_HEADER]: '1', ...(cookie ? { cookie } : {}) } }),
    allowedOrigins: OWN_ORIGINS,
  });
}
