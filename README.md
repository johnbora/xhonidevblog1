# XhoniBora.com

Forward Deployed Engineer portfolio, proof-of-work project ledger, engineering writing, DevOps Vol. 1 & 2 curriculum, and visual journal built with **Astro 7** and deployed on **Vercel**.

## Highlights

- **4 Original Switchable Visual Themes** (`?theme=instrument|paper|monograph|telemetry` or topbar switcher):
  - **Instrument** *(default)* — IVUDEA dark obsidian ground, Sea Glass (`#75CCBC`) & Brass Gold (`#DAB464`) accents, procedural WebGL2 topographic contour shader.
  - **Paper** — Warm architectural drafting vellum light mode.
  - **Monograph** — Swiss editorial gallery paper, display serif headlines, vermilion accent.
  - **Telemetry** — Tactical contour dark workbench with live coordinate & scroll telemetry bar.
- **Proof-of-Work Ledger (`/portfolio/`):** Filterable FDE case studies across AI/MCP tooling, production Vercel deployments, 3D/WebGL, and cloud tooling.
- **Visual Journal (`/journal/`):** Full-color 3D renders, `.mp4`/`.webm` video turntables, and zero-bloat YouTube, X/Twitter, and Vimeo embeds via `astro-embed`.
- **Obsidian → Astro Pipeline (`pnpm vault:publish`):** Syncs ready/published notes from `C:\Users\xhoni\Vaults\IVUDEA-OS\20_Ventures\XhoniBora_Blog` with 17 automated unit tests (`pnpm test`).
- **Command Palette (`⌘K` / `Ctrl+K`):** Jump instantly to any dossier, article, DevOps track code (`AWS`, `K8S`, `TF`, `SEC`, etc.), or theme.

## Commands

```powershell
pnpm install                         # install dependencies
pnpm dev                             # start local dev server (http://localhost:4321)
pnpm test                            # run Obsidian converter unit tests
pnpm vault:publish -- --dry-run      # preview posts ready from IVUDEA-OS vault
pnpm vault:publish                   # sync ready/published notes into src/content/notes/vault/
pnpm build                           # type-check (astro check) & static build
```

## Deployment (Vercel + Squarespace DNS)

1. Import `johnbora/xhonidevblog1` in Vercel (Framework Preset: **Astro**, Build Command: `pnpm build`, Output Directory: `dist`).
2. Attach custom domain `xhonibora.com` and `www.xhonibora.com` in Vercel Project Settings → Domains.
3. Add Vercel's A/CNAME records in Squarespace Domains (**leave your existing Google Workspace `MX` records untouched**).
