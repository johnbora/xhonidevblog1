---
title: "Reduced OneNote MCP Server"
subtitle: "Zero-dependency Node.js ESM Model Context Protocol server for legacy Microsoft OneNote automation"
description: "Bridges AI coding agents into Microsoft OneNote across offline local fixtures, Microsoft Graph v1.0, and Windows Desktop COM—using surgical #data-id DOM patching and exact UTF-8 CF_HTML framing."
pillar: "ai-mcp"
docCode: "MCP-001"
company: "reduced"
year: 2026
role: "Architect & Sole Engineer"
impact: "12 MCP tools · 3 pluggable adapters (local / Graph v1.0 / Desktop COM) · 8 Graph compatibility validators (ON-01..08) · zero npm runtime dependencies"
stack: ["Node.js ESM", "MCP (stdio)", "Microsoft Graph v1.0", "Windows COM", "HTML AST", "node:test"]
visibility: "private-case-study"
status: "live"
featured: true
order: 1
published: true
---

## The Forward-Deployed Problem

Field-operations teams run real businesses inside legacy productivity suites like Microsoft OneNote—complete with freehand ink, nested status tables, and native to-do tags. Standard LLM/Graph integrations fail in production in three predictable ways:

1. **Token explosion:** Raw Microsoft Graph responses dump verbose XML/HTML metadata that exhausts agent context windows before useful work begins.
2. **Destructive page rewrites:** Naively rewriting a page wipes ink strokes, breaks `data-id` anchors, and corrupts nested `colspan`/`rowspan` operational tables.
3. **Windows clipboard corruption:** Computing Windows `CF_HTML` clipboard offsets with UTF-16 `String.length` instead of UTF-8 `Buffer.byteLength` mangles arrows (`→`), checkmarks (`✓`), and multi-byte symbols on Windows Desktop.

## Architecture

I engineered `onenote-mcp` as a **zero-dependency Node.js ESM MCP server** over `stdio` so it deploys cleanly in restricted environments with zero supply-chain bloat:

- **Token-efficient hierarchy navigation (`onenote_tree`, `onenote_search`):** Compresses Notebook → Section → Page hierarchies into compact maps instead of raw Graph payloads.
- **Native OneNote HTML dialect engine (`src/onenote-html.mjs`):** Parses `data-id` outlines, flips native `data-tag="to-do"` checkboxes in place, resolves nested `colspan`/`rowspan` tables into clean 2D matrices, compiles JSON table ASTs into inline-styled XHTML, and enforces **8 compatibility rules (`ON-01`–`ON-08`)**.
- **Surgical `#data-id` patching (`onenote_patch_page`, `onenote_toggle_todo`):** Supports `append`, `prepend`, `insert`, and `replace` targeting exact outline IDs with a `dryRun` diff preview before touching live customer notebooks.
- **Exact Windows `CF_HTML` framing (`src/cf-html.mjs`):** Uses strict UTF-8 byte-offset calculation (`Buffer.byteLength`) so generated tables paste cleanly into Windows OneNote Desktop.
- **Three pluggable transport adapters:** Runs offline out of the box (`local`), against live Microsoft 365 tenants (`graph`), or directly against local `.one` notebooks via PowerShell COM (`desktop-com`).

## Verification

Verified via automated unit tests and a live spawned-stdio 9-step MCP integration harness (`npm test` / `npm run demo`).
