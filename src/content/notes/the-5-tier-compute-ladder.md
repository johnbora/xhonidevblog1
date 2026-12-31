---
title: "The 5-Tier Compute Ladder: Never Pay an LLM to Run a For Loop"
description: "How a deterministic Tier-0 script layer cuts multi-agent token spend by over 90% while eliminating context rot and hallucinated file audits."
kicker: "AI Systems"
pubDate: 2026-12-18
featured: false
published: false
track: "cicd"
company: "agency-interregnum"
tags: ["ai-agents", "orchestration", "cost-engineering", "node"]
---

Most production AI agent prototypes fail for a mundane reason: teams pay frontier reasoning models to perform deterministic file loops, regex parsing, and template generation.

Across `regnum-os`—my Git-synced knowledge base consolidating 16 legacy vaults and 2,177 technical PDFs—I enforce one operational law for every coding agent:

> **Code handles volume, repetition, math, files, and formatting (`$0`).**
> **LLMs handle ambiguity, judgment, architecture, and synthesis (`$$`).**

## The 5-Tier Compute Ladder

Before invoking an LLM turn, every workflow is routed to the lowest tier that can solve it deterministically:

| Tier | Mechanism | Cost | Speed | When to Use |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 0** | Deterministic script (Node `.mjs` / Python / PowerShell) | `$0` | `0.5–5s` | Listing, hashing, SHA-256 deduping, PDF TOC extraction, link validation, rendering templates from JSON |
| **Tier 1** | Single Main Agent | Low | Seconds | Targeted 1–3 file edits, architecture design, writing a Tier-0 script |
| **Tier 2** | Single Isolated Subagent | Medium | `15–60s` | Surveying 10–30 messy files without polluting main context |
| **Tier 3** | Code-Driven Parallel Workflow | Low–Med | `1–5m` | Genuine LLM judgment across 10–200 items using fast models (`flash_lite`) + strict JSON schemas |
| **Tier 4** | Multi-Agent Swarm | High | `5–30m` | Complex cross-domain engineering requiring parallel workspaces and iterative review |

## The Script-First Hybrid Pattern

When indexing hundreds of raw PDFs or auditing thousands of Markdown notes, dumping files into an agent burns `2M+` tokens and hallucinates counts. Instead, the pipeline splits cleanly:

```text
[2,177 Raw PDFs]
      │
      ▼  TIER 0: Node.js Script ($0 tokens, <10s)
         • SHA-256 deduplication across legacy folders
         • Extract filenames, byte sizes, bookmarks/TOC
         • Emit compact pdf-catalog.json manifest
      │
      ▼  TIER 3 (Optional): Parallel fast-model fan-out
         • Strict JSON schema classification ONLY for ambiguous titles
      │
      ▼  TIER 0: Deterministic Renderer ($0 tokens, 2s)
         • Generate Obsidian study cards & master index locally
```

The result is identical to an all-LLM pipeline on ambiguous synthesis, strictly **more accurate** on counts and links, and **>90% cheaper** in token spend and wall-clock latency.
