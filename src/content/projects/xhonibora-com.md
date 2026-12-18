---
title: "XhoniBora.com"
description: "This site. A retro desktop-style Astro blog, DevOps learning tracker, and engineering portfolio."
year: 2026
role: "Design and development"
stack: ["Astro", "TypeScript", "Obsidian"]
url: "https://xhonibora.com"
repo: "https://github.com/johnbora/xhonidevblog1"
status: "in-progress"
order: 1
featured: true
image: "/projects/xhonibora-com.png"
imageAlt: "The XhoniBora.com desktop in the Standard scheme"
published: true
---

## What it is

A static Astro site styled as a 1990s desktop crossed with a classic enterprise GUI. Articles open as windows, the portfolio opens as an explorer, DevOps tracks mirror my Obsidian study vault, and the command field accepts short codes such as `NOTES`, `DEVOPS`, or `PORT`.

## Architecture

- **Astro 7** for static pages, content collections, RSS, sitemap, and automatic Atkinson image dithering
- **Obsidian → Astro pipeline** (`pnpm vault:publish`) syncing ready/published posts directly from `IVUDEA-OS`
- **Three colour schemes** (`Standard`, `Night shift`, and `Survey`) with keyboard-first command navigation
