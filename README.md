# XhoniBora.com

Forward Deployed Engineer portfolio, proof-of-work project ledger, engineering writing, DevOps Vol. 1 & 2 curriculum, and visual journal built with **Astro 7** and deployed on **Vercel**.

## Highlights

- **Kinetic Specialist Workbench (Telemetry × ChubbyCherry):** Dense 1px hairline folder tree + mobile slide-over drawer, inline SAP-style transaction command bar (`/nRCD3`, `/n3D`, `/nTERM`, `/nWORK`, `/nAWS`–`/nSEC`), zero fake status LEDs, opt-in Web Audio mechanical acoustics (`[SFX: OFF/ON]`), stateful URL + `sessionStorage` memory, and an In-Workbench Preview Drawer for external Vercel deployments.
- **3 Native Interactive Specimens (`/`):**
  - `RCD-STD-003` — RoseCloud Loudoun County, VA interactive Deck Framing Plan S-1 + Plat Setback CAD & `.SVG` export.
  - `XB-3D-001` — Lazy-loaded Three.js GLB & shader pass inspector (`bora-mark.glb` + procedural Watch-Town pearlescent calibre, `PBR` / `WIREFRAME` / `NORMALS` / `CLAY` passes + live FPS/tris/camera HUD).
  - `CC-OPS-005` — ChubbyCherry clickable switchgear interlock bus + Reduced field-ops quote calculator + live tcode CLI.
- **Visual Media Archive (`/journal/`):** Strictly real studio renders, VFX lookdev plates, `.mp4`/`.webm` turntables, and zero-bloat YouTube/X embeds via `astro-embed` (zero placeholder boxes).
- **Obsidian → Astro Pipeline (`pnpm vault:publish`):** Syncs ready/published notes (including 3,500–5,000 word Proof-of-Work essays & Two-Letter Cipher Ring series) from `C:\Users\xhoni\HQ\20_Vaults\regnum-os\20_Ventures\XhoniBora_Blog` with 17 unit tests (`pnpm test`).

## Commands

```powershell
pnpm install                         # install dependencies
pnpm dev                             # start local dev server (http://localhost:4321)
pnpm test                            # run Obsidian converter unit tests
pnpm vault:publish -- --dry-run      # preview posts ready from regnum-os vault
pnpm vault:publish                   # sync ready/published notes into src/content/notes/vault/
pnpm build                           # type-check (astro check) & static build
```

## Deployment (Vercel + Squarespace DNS)

1. Import `johnbora/xhonidevblog1` in Vercel (Framework Preset: **Astro**, Build Command: `pnpm build`, Output Directory: `dist`).
2. Attach custom domain `xhonibora.com` and `www.xhonibora.com` in Vercel Project Settings → Domains.
3. Add Vercel's A/CNAME records in Squarespace Domains (**leave your existing Google Workspace `MX` records untouched**).
