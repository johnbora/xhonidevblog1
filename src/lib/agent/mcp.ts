/**
 * Read-only MCP server for xhonibora.com over Streamable HTTP.
 *
 * Speaks both protocol eras:
 * - 2026-07-28 (stateless): per-request `_meta` version and capabilities,
 *   `server/discover`, mirrored `MCP-Protocol-Version` / `Mcp-Method` / `Mcp-Name` headers.
 * - 2025-03-26 through 2025-11-25: `initialize` handshake, no sessions issued.
 *
 * The tools read the build-time page catalog (dist/agent/catalog.json).
 */
import { searchCatalog, type Catalog } from './catalog.ts';

export const MODERN_VERSIONS = ['2026-07-28'] as const;
export const LEGACY_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;
export const SUPPORTED_VERSIONS: string[] = [...MODERN_VERSIONS, ...LEGACY_VERSIONS];

export const SERVER_INFO = {
  name: 'com.xhonibora/site',
  title: 'Xhoni Bora MCP Server',
  version: '1.0.0',
  websiteUrl: 'https://xhonibora.com/mcp/',
};

export const INSTRUCTIONS =
  'Read-only access to xhonibora.com, the operating record of Xhoni Bora: companies, engineered systems, essays and DevOps tracks. ' +
  'Call search_site to find pages by keyword, list_pages to see every page, and get_page to read one page as Markdown.';

const HEADER_MISMATCH = -32020;
const UNSUPPORTED_PROTOCOL_VERSION = -32022;
const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const TOOLS = [
  {
    name: 'get_page',
    title: 'Get page',
    description: 'Return one page of xhonibora.com as Markdown. Pass a site path such as "/", "/about/" or "/portfolio/onenote-mcp/".',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Site path of the page, for example /notes/ or /experience/.' } },
      required: ['path'],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: 'list_pages',
    title: 'List pages',
    description: 'List every page on xhonibora.com with its title, description, section and Markdown URL. Optionally filter by section name.',
    inputSchema: {
      type: 'object',
      properties: { section: { type: 'string', description: 'Optional section filter, for example "System Ledger", "Journal" or "Companies".' } },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: 'search_site',
    title: 'Search site',
    description: 'Keyword search across all pages of xhonibora.com. Returns the best matching pages with a short snippet.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords, for example "OneNote" or "real estate".' },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Maximum results. Default 5.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
] as const;

export interface McpDeps {
  loadCatalog: () => Promise<Catalog>;
  /** Origins allowed to call the endpoint from a browser, besides the request's own origin. */
  allowedOrigins?: string[];
}

export type Json = Record<string, unknown>;
type Id = string | number | null;

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}

function rpcError(id: Id, code: number, message: string, status: number, data?: unknown): Response {
  const error: Json = { code, message };
  if (data !== undefined) error.data = data;
  const body: Json = { jsonrpc: '2.0', error };
  if (id !== null) body.id = id;
  return json(body, status);
}

/** Decode the `=?base64?...?=` sentinel used for non-ASCII header values. */
export function decodeHeaderValue(value: string | null): string | null {
  if (value === null) return null;
  const m = value.match(/^=\?base64\?(.*)\?=$/);
  if (!m) return value;
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(m[1]!), (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

function originAllowed(request: Request, allowed: string[]): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const own = new URL(request.url).origin;
  return origin === own || allowed.includes(origin);
}

function text(t: string) {
  return [{ type: 'text', text: t }];
}

async function callTool(name: string, args: Json, deps: McpDeps): Promise<Json> {
  const catalog = await deps.loadCatalog();
  if (name === 'get_page') {
    const raw = typeof args.path === 'string' ? args.path.trim() : '';
    if (!raw) return { content: text('The "path" argument is required, for example "/about/".'), isError: true };
    let path = raw;
    try {
      path = new URL(raw, catalog.site).pathname;
    } catch {
      /* keep raw */
    }
    if (!path.endsWith('/')) path += '/';
    const page = catalog.pages.find((p) => p.path === path);
    if (!page) {
      return { content: text(`No page at ${path}. Call list_pages or search_site to find a valid path.`), isError: true };
    }
    return { content: text(page.markdown) };
  }
  if (name === 'list_pages') {
    const section = typeof args.section === 'string' ? args.section.trim().toLowerCase() : '';
    const pages = catalog.pages
      .filter((p) => !section || p.section.toLowerCase() === section)
      .map(({ path, title, description, section: s, url, markdownUrl }) => ({ path, title, description, section: s, url, markdownUrl }));
    return { content: text(JSON.stringify({ pages }, null, 2)) };
  }
  if (name === 'search_site') {
    const query = typeof args.query === 'string' ? args.query : '';
    if (!query.trim()) return { content: text('The "query" argument is required.'), isError: true };
    const limit = typeof args.limit === 'number' && Number.isInteger(args.limit) ? args.limit : 5;
    const hits = searchCatalog(catalog.pages, query, limit);
    return { content: text(hits.length ? JSON.stringify({ results: hits }, null, 2) : `No pages match "${query}".`) };
  }
  throw new Error(`unknown tool ${name}`);
}

/** What one MCP endpoint offers. The protocol part, `serveMcp`, is the same for each. */
export interface McpServer {
  info: { name: string; title: string; version: string; websiteUrl: string };
  instructions: string;
  tools: readonly { name: string }[];
  /** `private` when the answer depends on who asks. */
  cacheScope: 'public' | 'private';
  call: (name: string, args: Json) => Promise<Json>;
}

const MAX_BODY = 100_000;

/** Handle one HTTP request to the public, read-only MCP endpoint. */
export function handleMcp(request: Request, deps: McpDeps): Promise<Response> {
  return serveMcp(
    request,
    { info: SERVER_INFO, instructions: INSTRUCTIONS, tools: TOOLS, cacheScope: 'public', call: (name, args) => callTool(name, args, deps) },
    deps.allowedOrigins,
  );
}

/** Speak MCP over one HTTP request on behalf of `server`. */
export async function serveMcp(request: Request, server: McpServer, allowedOrigins: string[] = []): Promise<Response> {
  const toolNames = new Set(server.tools.map((t) => t.name));
  if (!originAllowed(request, allowedOrigins)) {
    return rpcError(null, INVALID_REQUEST, 'Origin not allowed', 403);
  }
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY) return rpcError(null, INVALID_REQUEST, 'Body too large', 413);
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return rpcError(null, PARSE_ERROR, 'Parse error', 400);
  }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || (msg as Json).jsonrpc !== '2.0' || typeof (msg as Json).method !== 'string') {
    return rpcError(null, INVALID_REQUEST, 'Body must be a single JSON-RPC 2.0 request or notification', 400);
  }

  const m = msg as Json;
  const method = m.method as string;
  const hasId = 'id' in m && (typeof m.id === 'string' || typeof m.id === 'number');
  const id: Id = hasId ? (m.id as string | number) : null;
  const params = (m.params && typeof m.params === 'object' ? m.params : {}) as Json;
  const meta = (params._meta && typeof params._meta === 'object' ? params._meta : {}) as Json;

  // Notifications get 202 with no body (e.g. legacy notifications/initialized).
  if (!hasId) {
    if ('id' in m) return rpcError(null, INVALID_REQUEST, 'Request id must be a string or number', 400);
    return new Response(null, { status: 202 });
  }

  const headerVersion = request.headers.get('mcp-protocol-version');
  const bodyVersion = meta['io.modelcontextprotocol/protocolVersion'];

  // ── 2026-07-28 era: version travels in the body ───────────────────────────
  if (typeof bodyVersion === 'string' || (headerVersion && (MODERN_VERSIONS as readonly string[]).includes(headerVersion))) {
    if (typeof bodyVersion !== 'string') {
      return rpcError(id, INVALID_PARAMS, 'Missing _meta["io.modelcontextprotocol/protocolVersion"]', 400);
    }
    if (headerVersion !== bodyVersion) {
      return rpcError(id, HEADER_MISMATCH, `Header mismatch: MCP-Protocol-Version header '${headerVersion ?? ''}' does not match body value '${bodyVersion}'`, 400);
    }
    if (!(MODERN_VERSIONS as readonly string[]).includes(bodyVersion)) {
      return rpcError(id, UNSUPPORTED_PROTOCOL_VERSION, `Unsupported protocol version: ${bodyVersion}`, 400, {
        supported: SUPPORTED_VERSIONS,
        requested: bodyVersion,
      });
    }
    const methodHeader = request.headers.get('mcp-method');
    if (methodHeader !== method) {
      return rpcError(id, HEADER_MISMATCH, `Header mismatch: Mcp-Method header '${methodHeader ?? ''}' does not match body value '${method}'`, 400);
    }
    if (method === 'tools/call') {
      const nameHeader = decodeHeaderValue(request.headers.get('mcp-name'));
      if (nameHeader !== params.name) {
        return rpcError(id, HEADER_MISMATCH, `Header mismatch: Mcp-Name header does not match body value '${String(params.name)}'`, 400);
      }
    }
    const caps = meta['io.modelcontextprotocol/clientCapabilities'];
    if (!caps || typeof caps !== 'object' || Array.isArray(caps)) {
      return rpcError(id, INVALID_PARAMS, 'Missing _meta["io.modelcontextprotocol/clientCapabilities"]', 400);
    }

    const done = (result: Json) =>
      json({
        jsonrpc: '2.0',
        id,
        result: { resultType: 'complete', ...result, _meta: { 'io.modelcontextprotocol/serverInfo': server.info } },
      });

    switch (method) {
      case 'server/discover':
        return done({
          supportedVersions: SUPPORTED_VERSIONS,
          capabilities: { tools: { listChanged: false } },
          instructions: server.instructions,
          ttlMs: 3_600_000,
          cacheScope: server.cacheScope,
        });
      case 'tools/list':
        return done({ tools: server.tools, ttlMs: 3_600_000, cacheScope: server.cacheScope });
      case 'tools/call': {
        const name = String(params.name ?? '');
        if (!toolNames.has(name)) return rpcError(id, INVALID_PARAMS, `Unknown tool: ${name}`, 400);
        return done(await server.call(name, (params.arguments ?? {}) as Json));
      }
      default:
        return rpcError(id, METHOD_NOT_FOUND, `Method not found: ${method}`, 404);
    }
  }

  // ── 2025-03-26 … 2025-11-25 era: initialize handshake, no sessions ───────
  if (headerVersion && !(LEGACY_VERSIONS as readonly string[]).includes(headerVersion)) {
    return rpcError(id, INVALID_REQUEST, `Unsupported MCP-Protocol-Version: ${headerVersion}`, 400, { supported: SUPPORTED_VERSIONS });
  }
  const ok = (result: Json) => json({ jsonrpc: '2.0', id, result });

  switch (method) {
    case 'initialize': {
      const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      const protocolVersion = (LEGACY_VERSIONS as readonly string[]).includes(requested) ? requested : LEGACY_VERSIONS[0];
      return ok({
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: server.info,
        instructions: server.instructions,
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: server.tools });
    case 'tools/call': {
      const name = String(params.name ?? '');
      if (!toolNames.has(name)) return rpcError(id, INVALID_PARAMS, `Unknown tool: ${name}`, 200);
      return ok(await server.call(name, (params.arguments ?? {}) as Json));
    }
    default:
      return rpcError(id, METHOD_NOT_FOUND, `Method not found: ${method}`, 200);
  }
}
