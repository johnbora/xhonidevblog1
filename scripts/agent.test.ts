// Agent-readiness tests: Markdown negotiation, Markdown 404, MCP server, llms.txt,
// structured data and trust pages. Run with: pnpm test (after pnpm build for the dist checks).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { markdownPathFor, negotiateMarkdown, notFoundMarkdown, prefersMarkdown } from '../src/lib/agent/negotiate.ts';
import { htmlToMarkdown } from '../src/lib/agent/markdown.ts';
import { pathFromHtmlFile, renderLlmsTxt, searchCatalog, shortTitle, type Catalog } from '../src/lib/agent/catalog.ts';
import { decodeHeaderValue, handleMcp, SUPPORTED_VERSIONS } from '../src/lib/agent/mcp.ts';
import { routeAgentRequest } from '../src/lib/agent/router.ts';
import { HOME_KNOWS_ABOUT } from '../src/lib/agent/structured-data.ts';

const ORIGIN = 'https://xhonibora.com';

const catalog: Catalog = {
  site: ORIGIN,
  name: 'Xhoni Bora',
  description: 'Operating record of Xhoni Bora.',
  generated: '2026-12-19T00:00:00.000Z',
  pages: [
    { path: '/', url: `${ORIGIN}/`, markdownUrl: `${ORIGIN}/index.md`, title: 'Xhoni Bora', description: 'Home', section: 'Home', markdown: '# Xhoni Bora\n\nFounder.' },
    {
      path: '/portfolio/onenote-mcp/',
      url: `${ORIGIN}/portfolio/onenote-mcp/`,
      markdownUrl: `${ORIGIN}/portfolio/onenote-mcp/index.md`,
      title: 'Reduced OneNote MCP Server',
      description: 'OneNote automation',
      section: 'System Ledger',
      markdown: '# Reduced OneNote MCP Server\n\nBridges agents into Microsoft OneNote.',
    },
  ],
};

const assets: Record<string, string> = {
  '/index.md': '---\ntitle: "Xhoni Bora"\n---\n\n# Xhoni Bora\n',
  '/about/index.md': '# About\n',
  '/agent/catalog.json': JSON.stringify(catalog),
};
const fetchAsset = async (url: URL) =>
  assets[url.pathname] !== undefined ? new Response(assets[url.pathname]) : new Response('missing', { status: 404 });

describe('prefersMarkdown', () => {
  it('selects Markdown only when asked for explicitly', () => {
    assert.equal(prefersMarkdown('text/markdown'), true);
    assert.equal(prefersMarkdown('text/markdown, text/html;q=0.9'), true);
    assert.equal(prefersMarkdown('text/html, text/markdown;q=0.5'), false);
    assert.equal(prefersMarkdown('text/markdown;q=0'), false);
    assert.equal(prefersMarkdown('text/html,application/xhtml+xml,*/*;q=0.8'), false);
    assert.equal(prefersMarkdown('*/*'), false);
    assert.equal(prefersMarkdown(null), false);
  });
});

describe('markdownPathFor', () => {
  it('maps page paths to their index.md twin', () => {
    assert.equal(markdownPathFor('/'), '/index.md');
    assert.equal(markdownPathFor('/notes/'), '/notes/index.md');
    assert.equal(markdownPathFor('/portfolio/onenote-mcp'), '/portfolio/onenote-mcp/index.md');
  });
  it('rejects traversal and file paths', () => {
    assert.equal(markdownPathFor('/../etc/'), null);
    assert.equal(markdownPathFor('/%2e%2e/x/'), null);
    assert.equal(markdownPathFor('/rss.xml'), null);
  });
});

describe('negotiateMarkdown', () => {
  it('serves Markdown with Vary: Accept for Accept: text/markdown', async () => {
    const res = await negotiateMarkdown(new Request(`${ORIGIN}/`, { headers: { accept: 'text/markdown' } }), { fetchAsset });
    assert.ok(res);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/markdown; charset=utf-8');
    assert.equal(res.headers.get('vary'), 'Accept');
    assert.match(await res.text(), /^---\ntitle: "Xhoni Bora"/);
  });
  it('leaves HTML requests to the static build', async () => {
    const res = await negotiateMarkdown(new Request(`${ORIGIN}/`, { headers: { accept: 'text/html' } }), { fetchAsset });
    assert.equal(res, undefined);
  });
  it('returns 404 with a Markdown body for a missing page', async () => {
    const res = await negotiateMarkdown(new Request(`${ORIGIN}/__probe-404/`, { headers: { accept: 'text/markdown' } }), { fetchAsset });
    assert.ok(res);
    assert.equal(res.status, 404);
    assert.equal(res.headers.get('content-type'), 'text/markdown; charset=utf-8');
    assert.equal(res.headers.get('vary'), 'Accept');
    const body = await res.text();
    assert.ok(body.length >= 20);
    assert.match(body, /\(https:\/\/xhonibora\.com\/llms\.txt\)/);
    assert.match(body, /sitemap-index\.xml/);
  });
  it('answers HEAD without a body', async () => {
    const res = await negotiateMarkdown(new Request(`${ORIGIN}/about/`, { method: 'HEAD', headers: { accept: 'text/markdown' } }), { fetchAsset });
    assert.equal(res?.status, 200);
    assert.equal(await res?.text(), '');
  });
  it('404 body strips backticks from the path', () => {
    assert.doesNotMatch(notFoundMarkdown('/a`b', ORIGIN), /a`b/);
  });
});

describe('htmlToMarkdown', () => {
  const html = `<!doctype html><html><head><title>About · Xhoni Bora</title>
    <meta name="description" content="About &amp; more"><link rel="canonical" href="https://xhonibora.com/about/"></head>
    <body><header>chrome</header><main id="main"><h1>About</h1><p>See <a href="/portfolio/">the ledger</a>.</p>
    <script>alert(1)</script><button>Click</button><svg><text>x</text></svg><img src="/a.png" alt="">
    <span aria-hidden="true">deco</span></main></body></html>`;
  it('keeps main content, absolutizes links and drops chrome', () => {
    const { markdown, meta } = htmlToMarkdown(html, 'https://xhonibora.com/about/');
    assert.equal(meta.description, 'About & more');
    assert.match(markdown, /^---\ntitle: "About · Xhoni Bora"\ndescription: "About & more"\nurl: "https:\/\/xhonibora.com\/about\/"\n---/);
    assert.match(markdown, /# About/);
    assert.match(markdown, /\[the ledger\]\(https:\/\/xhonibora\.com\/portfolio\/\)/);
    for (const junk of ['chrome', 'alert', 'Click', 'deco', 'a.png']) assert.doesNotMatch(markdown, new RegExp(junk));
  });
});

describe('catalog and llms.txt', () => {
  it('derives page paths from built files', () => {
    assert.equal(pathFromHtmlFile('index.html'), '/');
    assert.equal(pathFromHtmlFile('notes/x/index.html'), '/notes/x/');
    assert.equal(pathFromHtmlFile('404.html'), null);
    assert.equal(shortTitle('About · Xhoni Bora', 'Xhoni Bora'), 'About');
  });
  it('renders llms.txt in the llmstxt.org shape', () => {
    const txt = renderLlmsTxt(catalog);
    const lines = txt.split('\n');
    assert.equal(lines[0], '# Xhoni Bora');
    assert.equal(lines[2], '> Operating record of Xhoni Bora.');
    assert.match(txt, /^## System Ledger$/m);
    assert.match(txt, /^- \[Reduced OneNote MCP Server\]\(https:\/\/xhonibora\.com\/portfolio\/onenote-mcp\/index\.md\): OneNote automation$/m);
    assert.match(txt, /^## Agent endpoints$/m);
  });
  it('ranks title matches first', () => {
    const hits = searchCatalog(catalog.pages, 'onenote');
    assert.equal(hits[0]?.path, '/portfolio/onenote-mcp/');
    assert.deepEqual(searchCatalog(catalog.pages, ' '), []);
  });
});

// ── MCP server ─────────────────────────────────────────────────────────────
const mcpDeps = { loadCatalog: async () => catalog, allowedOrigins: [ORIGIN] };

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/mcp/`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
    body: JSON.stringify(body),
  });
}

const modernMeta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} };
const modernHeaders = (method: string, name?: string) => ({
  'mcp-protocol-version': '2026-07-28',
  'mcp-method': method,
  ...(name ? { 'mcp-name': name } : {}),
});

describe('MCP server, 2025 initialize era', () => {
  it('completes initialize without issuing a session', async () => {
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }), mcpDeps);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('mcp-session-id'), null);
    const body = await res.json();
    assert.equal(body.result.protocolVersion, '2025-06-18');
    assert.equal(body.result.serverInfo.name, 'com.xhonibora/site');
    assert.deepEqual(body.result.capabilities, { tools: { listChanged: false } });
  });
  it('falls back to the newest legacy version for an unknown request', async () => {
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '1999-01-01' } }), mcpDeps);
    assert.equal((await res.json()).result.protocolVersion, '2025-11-25');
  });
  it('accepts notifications with 202 and no body', async () => {
    const res = await handleMcp(post({ jsonrpc: '2.0', method: 'notifications/initialized' }), mcpDeps);
    assert.equal(res.status, 202);
    assert.equal(await res.text(), '');
  });
  it('lists and calls tools', async () => {
    const list = await (await handleMcp(post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { 'mcp-protocol-version': '2025-06-18' }), mcpDeps)).json();
    assert.deepEqual(list.result.tools.map((t: { name: string }) => t.name), ['get_page', 'list_pages', 'search_site']);
    const call = await (await handleMcp(post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_page', arguments: { path: '/portfolio/onenote-mcp' } } }), mcpDeps)).json();
    assert.match(call.result.content[0].text, /Bridges agents into Microsoft OneNote/);
    const miss = await (await handleMcp(post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_page', arguments: { path: '/nope/' } } }), mcpDeps)).json();
    assert.equal(miss.result.isError, true);
  });
  it('rejects an unknown MCP-Protocol-Version header', async () => {
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'mcp-protocol-version': '2024-01-01' }), mcpDeps);
    assert.equal(res.status, 400);
  });
});

describe('MCP server, 2026-07-28 stateless era', () => {
  it('implements server/discover with cache hints', async () => {
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: { _meta: modernMeta } }, modernHeaders('server/discover')), mcpDeps);
    assert.equal(res.status, 200);
    const { result } = await res.json();
    assert.equal(result.resultType, 'complete');
    assert.deepEqual(result.supportedVersions, SUPPORTED_VERSIONS);
    assert.equal(result.cacheScope, 'public');
    assert.equal(typeof result.ttlMs, 'number');
    assert.equal(result._meta['io.modelcontextprotocol/serverInfo'].name, 'com.xhonibora/site');
  });
  it('calls a tool when headers mirror the body', async () => {
    const res = await handleMcp(
      post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_site', arguments: { query: 'OneNote' }, _meta: modernMeta } }, modernHeaders('tools/call', 'search_site')),
      mcpDeps,
    );
    const { result } = await res.json();
    assert.equal(result.resultType, 'complete');
    assert.match(result.content[0].text, /onenote-mcp/);
  });
  it('returns HeaderMismatch (-32020) when headers disagree with the body', async () => {
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: { _meta: modernMeta } }, modernHeaders('tools/call')), mcpDeps);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, -32020);
    const nameRes = await handleMcp(
      post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_page', arguments: { path: '/' }, _meta: modernMeta } }, modernHeaders('tools/call', 'list_pages')),
      mcpDeps,
    );
    assert.equal((await nameRes.json()).error.code, -32020);
  });
  it('returns UnsupportedProtocolVersion (-32022) for unknown versions', async () => {
    const meta = { ...modernMeta, 'io.modelcontextprotocol/protocolVersion': '2099-01-01' };
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 5, method: 'tools/list', params: { _meta: meta } }, { 'mcp-protocol-version': '2099-01-01', 'mcp-method': 'tools/list' }), mcpDeps);
    assert.equal(res.status, 400);
    const { error } = await res.json();
    assert.equal(error.code, -32022);
    assert.deepEqual(error.data, { supported: SUPPORTED_VERSIONS, requested: '2099-01-01' });
  });
  it('rejects a request without clientCapabilities (-32602)', async () => {
    const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' };
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 6, method: 'tools/list', params: { _meta: meta } }, modernHeaders('tools/list')), mcpDeps);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, -32602);
  });
  it('returns 404 with -32601 for unknown methods', async () => {
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 7, method: 'prompts/list', params: { _meta: modernMeta } }, modernHeaders('prompts/list')), mcpDeps);
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error.code, -32601);
  });
  it('decodes Base64 sentinel header values', () => {
    assert.equal(decodeHeaderValue('=?base64?SGVsbG8sIOS4lueVjA==?='), 'Hello, 世界');
    assert.equal(decodeHeaderValue('plain'), 'plain');
  });
});

describe('MCP transport rules', () => {
  it('answers GET and DELETE with 405', async () => {
    for (const method of ['GET', 'DELETE']) {
      const res = await handleMcp(new Request(`${ORIGIN}/mcp/`, { method }), mcpDeps);
      assert.equal(res.status, 405);
      assert.equal(res.headers.get('allow'), 'POST');
    }
  });
  it('rejects foreign Origin headers with 403', async () => {
    const res = await handleMcp(post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' }), mcpDeps);
    assert.equal(res.status, 403);
  });
  it('rejects batches and bad JSON', async () => {
    assert.equal((await handleMcp(post([{ jsonrpc: '2.0', id: 1, method: 'ping' }]), mcpDeps)).status, 400);
    const bad = new Request(`${ORIGIN}/mcp/`, { method: 'POST', body: '{', headers: { 'content-type': 'application/json' } });
    assert.equal((await (await handleMcp(bad, mcpDeps)).json()).error.code, -32700);
  });
});

describe('routeAgentRequest', () => {
  it('serves discovery documents with their media types', async () => {
    const files: Record<string, string> = { '/.well-known/mcp/server-card.json': '{"name":"com.xhonibora/site"}', '/.well-known/ai-catalog.json': '{"entries":[]}' };
    const deps = { fetchAsset: async (u: URL) => (files[u.pathname] ? new Response(files[u.pathname]) : new Response('', { status: 404 })) };
    const card = await routeAgentRequest(new Request(`${ORIGIN}/.well-known/mcp/server-card.json`), deps);
    assert.equal(card?.headers.get('content-type'), 'application/mcp-server-card+json');
    assert.equal(card?.headers.get('access-control-allow-origin'), '*');
    assert.equal(await card?.text(), files['/.well-known/mcp/server-card.json']);
    const cat = await routeAgentRequest(new Request(`${ORIGIN}/.well-known/ai-catalog.json`), deps);
    assert.equal(cat?.headers.get('content-type'), 'application/ai-catalog+json');
    const sub = await routeAgentRequest(new Request(`${ORIGIN}/.well-known/ai-catalog.json`, { headers: { 'x-xb-agent-subrequest': '1' } }), deps);
    assert.equal(sub, undefined);
  });

  it('sends POST /mcp/ to the MCP server and leaves the docs page alone', async () => {
    const rpc = await routeAgentRequest(post({ jsonrpc: '2.0', id: 1, method: 'ping' }), { fetchAsset });
    assert.equal(rpc?.status, 200);
    const page = await routeAgentRequest(new Request(`${ORIGIN}/mcp/`, { headers: { accept: 'text/html' } }), { fetchAsset });
    assert.equal(page, undefined);
    const sse = await routeAgentRequest(new Request(`${ORIGIN}/mcp/`, { headers: { accept: 'text/event-stream' } }), { fetchAsset });
    assert.equal(sse?.status, 405);
  });
});

// ── Build output (skipped when dist/ is absent) ──────────────────────────────
const DIST = join(import.meta.dirname, '..', 'dist');
const hasDist = existsSync(join(DIST, 'index.html'));

function visibleText(html: string): string {
  return html
    .replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

function htmlFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return htmlFiles(full);
    return name === 'index.html' ? [full] : [];
  });
}

describe('build output', { skip: !hasDist && 'run pnpm build first' }, () => {
  it('advertises a Markdown alternate only where one exists', () => {
    const notFound = readFileSync(join(DIST, '404.html'), 'utf8');
    assert.doesNotMatch(notFound, /type="text\/markdown"/);
    const about = readFileSync(join(DIST, 'about', 'index.html'), 'utf8');
    assert.match(about, /<link rel="alternate" type="text\/markdown" href="https:\/\/xhonibora\.com\/about\/index\.md">/);
  });

  it('writes a Markdown twin for every page', () => {
    for (const file of htmlFiles(DIST)) {
      const md = file.replace(/index\.html$/, 'index.md');
      assert.ok(existsSync(md), `missing ${md}`);
      assert.ok(readFileSync(md, 'utf8').length > 100, `${md} is too short`);
    }
  });

  it('homepage has one H1, sequential headings and 500+ characters of raw text', () => {
    const html = readFileSync(join(DIST, 'index.html'), 'utf8');
    const levels = [...html.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
    assert.equal(levels.filter((l) => l === 1).length, 1);
    assert.equal(levels[0], 1);
    for (let i = 1; i < levels.length; i++) assert.ok(levels[i]! <= levels[i - 1]! + 1, `heading jump h${levels[i - 1]} -> h${levels[i]}`);
    assert.ok(visibleText(html).length > 500);
  });

  it('homepage JSON-LD parses and every knowsAbout term appears on the page', () => {
    const html = readFileSync(join(DIST, 'index.html'), 'utf8');
    const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    assert.ok(raw, 'no JSON-LD');
    const data = JSON.parse(raw);
    const person = data['@graph'].find((n: { '@type': string }) => n['@type'] === 'Person');
    assert.deepEqual(person.knowsAbout, HOME_KNOWS_ABOUT);
    assert.ok(person.sameAs.includes('https://github.com/johnbora'));
    const text = visibleText(html).toLowerCase();
    for (const term of HOME_KNOWS_ABOUT) assert.ok(text.includes(term.toLowerCase()), `"${term}" not in homepage text`);
  });

  it('trust pages carry 500+ characters of main content', () => {
    for (const page of ['about', 'contact', 'privacy', 'mcp']) {
      const html = readFileSync(join(DIST, page, 'index.html'), 'utf8');
      const main = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i)?.[1] ?? '';
      assert.ok(visibleText(main).length >= 500, `/${page}/ main text is ${visibleText(main).length} chars`);
      assert.match(html, /<h1\b/);
    }
  });

  it('publishes llms.txt, the catalog, the server card and the AI catalog', () => {
    const llms = readFileSync(join(DIST, 'llms.txt'), 'utf8');
    assert.match(llms, /^# Xhoni Bora\n\n> /);
    const cat = JSON.parse(readFileSync(join(DIST, 'agent', 'catalog.json'), 'utf8')) as Catalog;
    assert.ok(cat.pages.some((p) => p.path === '/about/'));
    assert.ok(cat.pages.every((p) => p.markdown.startsWith('---\ntitle: ')));

    const card = JSON.parse(readFileSync(join(DIST, '.well-known', 'mcp', 'server-card.json'), 'utf8'));
    assert.equal(card.$schema, 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json');
    assert.match(card.name, /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
    assert.ok(card.description.length <= 100);
    assert.deepEqual(card.remotes[0].supportedProtocolVersions, SUPPORTED_VERSIONS);
    assert.equal(card.remotes[0].type, 'streamable-http');

    const aiCatalog = JSON.parse(readFileSync(join(DIST, '.well-known', 'ai-catalog.json'), 'utf8'));
    assert.equal(aiCatalog.entries[0].type, 'application/mcp-server-card+json');
    assert.equal(aiCatalog.entries[0].url, 'https://xhonibora.com/.well-known/mcp/server-card.json');
  });
});
