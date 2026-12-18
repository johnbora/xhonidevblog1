---
title: "Stormwind Library"
subtitle: "Local-first distraction-free writing application built with TypeScript, Rust, and Tauri"
description: "Cross-platform long-form writing and story-organization environment pairing a fast TypeScript editor frontend with native Rust/Tauri desktop packaging and live Vercel web delivery."
pillar: "production"
docCode: "STR-007"
company: "agency-interregnum"
year: 2026
role: "Creator & Full-Stack Engineer"
impact: "Live Vercel web build (200 OK) + native Rust/Tauri desktop shell for offline-first writing"
stack: ["TypeScript", "Rust", "Tauri", "Vite", "Vercel"]
url: "https://stormwind-library.vercel.app"
visibility: "private-case-study"
status: "live"
featured: false
order: 7
published: true
---

## Architecture

`Stormwind Library` was built to eliminate cloud-editor lag and subscription lock-in for long-form writing and worldbuilding:

- **Dual-target runtime:** Runs both as a lightweight native desktop application via **Rust + Tauri** (direct filesystem persistence, zero Electron RAM overhead) and as an instant web app deployed on **Vercel** (`stormwind-library.vercel.app`).
- **Modular frontend:** Clean TypeScript separation across `editor`, `project`, `session`, `shortcuts`, `storage`, `sound`, and `themes` modules.
- **Zero-distraction ergonomics:** Focus-first typography, instant local saves, and structured story/chapter organization.
