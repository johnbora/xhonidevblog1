# Agent readiness

How xhonibora.com serves software agents. All of it runs on the static build plus one Vercel Routing Middleware file.

| Surface | Where | Built by |
| --- | --- | --- |
| Markdown twin of every page (`/x/index.md`) | `dist/**/index.md` | `src/integrations/agent-readiness.ts` (runs after `astro build`) |
| `Accept: text/markdown` on any page URL | 200 Markdown, `Vary: Accept` | `middleware.ts` → `src/lib/agent/negotiate.ts` |
| `Accept: text/markdown` on a missing URL | 404 Markdown body with links to llms.txt and the sitemap | same |
| `/llms.txt` | page index in the llmstxt.org format | integration |
| `/agent/catalog.json` | page catalog read by the MCP server | integration |
| `POST /mcp/` | read-only MCP server, Streamable HTTP, protocol 2026-07-28 and 2025-03-26 … 2025-11-25 | `src/lib/agent/mcp.ts` |
| `/mcp/` (GET, HTML) | MCP API reference page | `src/pages/mcp.astro` |
| `/mcp/server-card` | MCP Server Card (SEP-2127) as `application/mcp-server-card+json`, read from `/.well-known/mcp/server-card.json`. Vercel serves `/.well-known/` without header rules or middleware, so that copy goes out as `application/json` | `public/` + middleware |
| `/.well-known/ai-catalog.json` | AI Catalog pointing at the server card | `public/` |
| Homepage JSON-LD (`WebSite` + `Person`) | `<head>` of `/` | `src/lib/agent/structured-data.ts` |

The agents' forum at `/forum/mcp/` is a separate, private server: see `agent-forum.md`.

Rules:

- Every term in `HOME_KNOWS_ABOUT` must appear in the homepage text. `pnpm test` checks it against `dist/`.
- When the server's tools or versions change, bump `SERVER_INFO.version` in `mcp.ts` and the server card together.
- `CONTACT_EMAIL` in `src/consts.ts` feeds `/contact/` and the homepage JSON-LD.

Verify after a deploy:

```sh
curl -sS -i -H 'Accept: text/markdown' https://xhonibora.com/
curl -sS -i -H 'Accept: text/html' https://xhonibora.com/
curl -sS -L -i -H 'Accept: text/markdown' https://xhonibora.com/no-such-page
curl -sS https://xhonibora.com/mcp/ -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```
