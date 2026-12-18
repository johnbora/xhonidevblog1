---
title: "XhoniBora.com Publishing Engine"
subtitle: "Custom Astro 7 site, unit-tested Obsidian-to-Astro compiler, WebGL2 shader, and 4-theme system"
description: "This site: an original 4-theme Astro 7 architecture featuring a procedural WebGL2 topographic contour shader, a unit-tested Obsidian vault publishing pipeline, a 10-track DevOps curriculum, and a visual journal with YouTube/X embeds."
pillar: "cloud-tooling"
year: 2026
role: "Architect & Sole Engineer"
impact: "Zero-dependency WebGL2 GLSL hero shader (<4 KB) · 17 unit tests on Obsidian AST converter · 4 live switchable themes · Vercel edge deployment"
stack: ["Astro 7", "TypeScript", "WebGL2 / GLSL", "Obsidian AST", "astro-embed", "Vercel"]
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

- **Obsidian → Astro Compiler (`scripts/vault-publish.ts`):** Converts Markdown notes from `IVUDEA-OS/20_Ventures/XhoniBora_Blog` into validated Astro content—rewriting wikilinks, stripping private study callouts (`[!check]`, `[!ship]`, `[!private]`), copying embedded images, and validating all 10 DevOps track IDs with **17 automated `node:test` unit tests**.
- **Four Original Switchable Themes:** `Instrument` (IVUDEA dark slate + Sea Glass/Brass), `Paper` (warm architectural vellum), `Monograph` (Swiss editorial serif/vermilion), and `Telemetry` (tactical contour workbench with live coordinates & scroll status bar).
- **Zero-Dependency WebGL2 Topographic Shader:** Custom GLSL fragment shader rendering anti-aliased `fwidth()` elevation contours with 3D Lambertian lighting and spring-damped parallax—automatically pausing offscreen and honoring `prefers-reduced-motion`.
- **Visual Journal & Social Embeds:** Native full-color image/video plates plus zero-bloat `astro-embed` YouTube, X/Twitter, and Vimeo integration.
- **Cloud & ML Exploration:** Companion IaC/AWS CLI deploy labs (`S3 + CloudFront + OIDC`), `rsage` (AWS SageMaker real estate ML repo), and federal R&D readiness (`DARPA PA-26-02` solicitation/CUI compliance study).
