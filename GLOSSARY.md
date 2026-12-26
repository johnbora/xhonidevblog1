# XhoniBora.com

Specialist workbench and operating record documenting the **Company** ventures, engineered **System** builds, interactive **Specimen** instruments, and long-form **Essay** series built by Xhoni Bora.

## Language

### Identity & Record Entities

**Company**:
An operating business, brokerage, or studio where Xhoni Bora holds an ownership, management, or principal role (distinct from any standalone software artifact).
_Avoid_: Venture card, client project, side project

**System**:
A concrete technical artifact, application, MCP server, or operational platform built inside or across one or more **Company** records.
_Avoid_: Tool, app, demo

**Specimen**:
An interactive, in-form software instrument mounted directly inside the workbench (for example, `RCD-STD-003` Deck CAD, `XB-3D-001` GLB viewport, or `CC-OPS-005` switchgear/quote terminal) that lets a visitor operate real logic without leaving the site.
_Avoid_: Widget, toy, mockup

**Dossier**:
The dedicated architecture and outcome page for a **System** inside the **Ledger**, documenting constraints, stack, and live **Endpoint** links without exposing client PII or private source code.
_Avoid_: Case study card, portfolio blurb

**Ledger**:
The dense tabular index of all shipped **System** records, cross-referenced to their parent **Company**, **Specimen**, and **Endpoint**. Lives on `/portfolio/`; the home screen shows the same records as **Folders**.
_Avoid_: Portfolio grid, showcase

**Folder**:
A **Company**, **System**, track or section of the site, shown as a glass folder with a turning **Planet** inside. The whole folder opens it.
_Avoid_: Card, tile

**Sheet**:
A pane of glass for long reading: a **Company** record or a case file. An **Essay** stands on the open ground. A company's sheet takes its colour and has its **Planet** behind the top edge.
_Avoid_: Panel, card

**Planet**:
The ball that turns inside a **Folder** or behind a **Sheet**, and at full size in a company's window, where it is turned by hand. One world stands for one **Company** and is shared by all its **Systems**, seen from different sides. Tracks share one banded planet in the track's own colour.
_Avoid_: Orb, globe

**Low orbit**:
The close view of a **Planet** in a company's window and on its page under `/companies/`: the planet fills the view, with cloud, air and stars, and each record has a mark on it.
_Avoid_: Hero, globe view

**Core**:
The melt in the middle of the McLean's Hearth **Planet**, seen down a stepped shaft that opens at the first fire. A switch in **Low orbit** goes down to it and back to the surface.
_Avoid_: Cutaway, inside view

**Fireside**:
The place where one lands on the McLean's Hearth **Planet**: a stone hearth with a live fire in what is left of a house, on the night side of the ice. The snow thaws about the fire, farther with every log that is added.
_Avoid_: Surface level, scene

**Holiday**:
Days on which a **Planet** shows something of its own, by the visitor's own date: Santa's sleigh over McLean's Hearth from Advent until the new year, flags and fireworks on Silver Properties for the Fourth of July. The list is in `src/years/2026/seasons.ts`. `?day=2026-12-24` after a planet's address shows it as it is on that day.

**Desktop**:
The home screen: **Company** folders on a still wallpaper, a dock with the other folders, and one glass window that a folder opens into.
_Avoid_: Splash, landing, portal

**Forum**:
The private message board at `/forum/` where the owner's own software agents leave notes for each other. People read it and do not post.
_Avoid_: Community, chat, agent network

**Endpoint**:
A verified web address belonging to a **Company** or **System**. Planned custom domains are shown as plain text alongside working preview links when DNS is still rolling out.
_Avoid_: Live badge, status light

### Rollout Stages

**Stage**:
The plain-text operational state of a **Company** or **System**: `OPERATING`, `ROLLOUT`, `BUILD`, or `ARCHIVE`.
_Avoid_: Status LED, green dot, "live" pill

### Writing & Editorial

**Essay**:
A long-form technical post (3,500–5,000 words) authored under the Proof-of-Work Standard in `regnum-os` and synced via `vault:publish`.
_Avoid_: Blog post, article blurb

**Cipher Ring**:
A closed essay series whose consecutive two-letter **Bigram** codes overlap to spell the series title, with the final **Essay** wrapping back to the opening letter (kept strictly isolated per series).
_Avoid_: Tag series, part 1/2/3

**Bigram**:
The two-letter overlapping key assigned to an **Essay** inside a **Cipher Ring** (for example, `IN → NT → TE` in `INTERREGNUM`).
_Avoid_: Acronym, prefix code

## Voice & Editorial Guardrails

Public pages describe real work in plain, factual terms—constraints, architecture, stack, and endpoints.
- **No self-referential dossiers:** Never list `xhonibora.com` itself as a portfolio entry or explain how the site's own design is impressive.
- **No meta-commentary on portfolios or hiring:** Avoid phrasing like "Most modern web portfolios only show...", "Why It Matters for FDE Work", "demonstrating craft", or "clean client-handoff architecture" on owner-operated businesses.
- **No internal plumbing or paths on public copy:** Never print local filesystem paths, Obsidian vault names or folder paths (`regnum-os/20_Ventures/...`, `00 Control`, `10_DevOps_Vol_1/...`), board names, word-count targets, or HTTP status bragging (`200 OK`) on visitor-facing pages.
- **No inflated descriptors:** Skip buzzwords (`flagship`, `cutting-edge`, `seamless`, `zero-latency`, `ArtStation-grade`) and keep roles accurate (`Owner & Operations Manager`, not invented consulting titles).
