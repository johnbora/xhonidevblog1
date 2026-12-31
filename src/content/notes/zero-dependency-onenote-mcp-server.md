---
title: "Surgical DOM Patching & UTF-8 Byte Offsets: Building a Zero-Dependency MCP Server for OneNote"
description: "Engineering notes from building a 12-tool Node.js ESM Model Context Protocol server across Microsoft Graph v1.0, Windows COM, and offline fixtures."
kicker: "MCP Architecture"
pubDate: 2026-12-16
featured: false
published: false
track: "security"
company: "reduced"
tags: ["mcp", "nodejs", "microsoft-graph", "enterprise-integration"]
---

Forward-deployed engineering rarely happens in greenfield repos. Real operators run critical workflows inside tools like Microsoft OneNote—complete with freehand ink, nested status tables, and native to-do tags.

When I wired AI agents into OneNote for field operations, off-the-shelf wrappers failed immediately: raw Graph API payloads wasted thousands of tokens per page, full-page writes destroyed ink annotations, and Windows `CF_HTML` clipboard framing silently corrupted UTF-8 arrows and checkmarks.

## Four Engineering Constraints That Shaped the Server

### 1. Zero Runtime Dependencies
`onenote-mcp` runs on pure **Node.js ESM** over `stdio` with zero third-party npm packages. That eliminates supply-chain friction and keeps startup latency negligible inside desktop agent hosts.

### 2. Surgical `#data-id` Patching With `dryRun`
Instead of replacing entire OneNote pages, `onenote_patch_page` and `onenote_toggle_todo` target exact `#data-id` outline elements (`append`, `prepend`, `insert`, `replace`) and expose a `dryRun` preview so agents verify changes before mutating live customer notebooks.

### 3. Native HTML Dialect & 2D Table Matrix Resolution
OneNote's XHTML subset rejects standard web HTML. The custom dialect engine (`src/onenote-html.mjs`) resolves nested `colspan`/`rowspan` tables into clean 2D matrices for agent reasoning, compiles JSON table ASTs back to inline-styled XHTML, and validates every outgoing payload against **8 Graph compatibility rules (`ON-01`–`ON-08`)**.

### 4. Exact UTF-8 Byte Offsets for Windows `CF_HTML`
Windows `CF_HTML` clipboard headers require exact **byte** offsets (`StartHTML`, `EndHTML`, `StartFragment`, `EndFragment`). Computing those with JavaScript's UTF-16 `String.length` shifts offsets whenever text contains multi-byte characters like `→` or `✓`. Using `Buffer.byteLength(chunk, 'utf8')` fixed every desktop paste anomaly cleanly.

## Pluggable Adapters for Safe Testing

The same 12 MCP tools run unchanged across three adapters:

- `local` — Offline deterministic fixtures for CI and `node:test` stdio integration tests.
- `graph` — Live cloud notebooks via Microsoft Graph v1.0.
- `desktop-com` — Local Windows `.one` notebooks bridged over PowerShell COM.
