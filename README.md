# XhoniBora.com

Forward Deployed Engineer portfolio, proof-of-work project ledger, engineering writing, DevOps Vol. 1 & 2 curriculum, and visual journal built with **Astro 7** and deployed on **Vercel**.

## Highlights

- **Glass surfaces, plain type:** the home screen is a glass desktop. Each company is a folder with a turning planet; it opens onto that planet in low orbit, which the visitor turns by hand to find the company's records. Everything else is in the dock and opens in one glass window (`src/years/2026/`; every year has its own look, see `docs/adr/0004-a-look-for-every-year.md`). Search on `Ctrl K` takes names and the short codes (`RCD3`, `3D`, `TERM`, `AWS` to `SEC`). Opt-in interface sound, stateful URL + `sessionStorage` memory, and a preview drawer for external sites. See `docs/adr/0002-glass-surfaces-and-plain-type.md`.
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
