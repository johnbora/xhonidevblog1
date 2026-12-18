---
title: "XhoniBora.com Specialist Workbench"
docCode: "XB-010"
company: "agency-interregnum"
subtitle: "Kinetic Astro 7 specialist workbench, Loudoun Deck CAD, lazy-loaded Three.js viewport, and Obsidian AST compiler"
description: "This site: a ChubbyCherry × Telemetry specialist workbench with mechanical audio feedback, stateful URL/session memory, an In-Workbench Preview Drawer, 3 native interactive specimens, and a unit-tested regnum-os publishing pipeline."
pillar: "cloud-tooling"
year: 2026
role: "Architect & Sole Engineer"
impact: "3 native interactive specimens (CAD SVG, Three.js GLB, Switchgear/Quote) · 17 unit tests on Obsidian AST converter · zero-asset Web Audio mechanical SFX"
stack: ["Astro 7", "TypeScript", "Three.js", "Web Audio API", "Obsidian AST", "Vercel"]
url: "https://xhonibora.com"
repo: "https://github.com/johnbora/xhonidevblog1"
visibility: "public"
status: "live"
featured: false
order: 10
published: true
---

## Engineering Architecture

Rather than shipping a stock blog template, `XhoniBora.com` is engineered as a fast, testable personal publishing platform:

- **Obsidian → Astro Compiler (`scripts/vault-publish.ts`):** Converts Markdown notes from `regnum-os/20_Ventures/XhoniBora_Blog` into validated Astro content—rewriting wikilinks, stripping private study callouts (`[!check]`, `[!ship]`, `[!private]`), copying embedded images, and validating all 10 DevOps track IDs with **17 automated `node:test` unit tests**.
- **Telemetry Workbench UI:** Deep obsidian contour ground (`#0a0b0c`), tactical amber (`#ff7a3d`) and signal green (`#6ee79c`) accents, custom geometric `XB` monogram, `⌘K` command palette, and live coordinate/scroll status bar.
- **Zero-Dependency WebGL2 Topographic Shader:** Custom GLSL fragment shader rendering anti-aliased `fwidth()` elevation contours with 3D Lambertian lighting and spring-damped parallax—automatically pausing offscreen and honoring `prefers-reduced-motion`.
- **Visual Journal & Social Embeds:** Native full-color image/video plates plus zero-bloat `astro-embed` YouTube, X/Twitter, and Vimeo integration.
- **Cloud & ML Exploration:** Companion IaC/AWS CLI deploy labs (`S3 + CloudFront + OIDC`), `rsage` (AWS SageMaker real estate ML repo), and federal R&D readiness (`DARPA PA-26-02` solicitation/CUI compliance study).
