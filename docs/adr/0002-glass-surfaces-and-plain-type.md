# Glass Surfaces and Plain Type

The site was styled as a terminal: a condensed monospaced face, uppercase codes, a command field in the top bar, a status bar at the foot and hairline tables. It read as clutter. The site now uses one proportional sans face, sentence case and frosted glass, modelled on the look and motion of the Glass Folder component by Gelatin UI.

## Considered Options

- **Install the component (rejected):** Glass Folder is a paid item with a per-seat licence and needs React, Tailwind and Motion. This repository is public, so licensed source cannot be committed here, and the site ships no React.
- **Keep the terminal look and loosen the spacing (rejected):** The codes and bars were the clutter, more than the spacing.
- **Our own parts in plain CSS (chosen):** `src/years/2026/theme.css`, `src/styles/controls.css` and the parts in `src/years/2026/`, written from scratch from the published behaviour: tokens, timings and proportions. No runtime library.

## Rules

- Type is one sans family. Reading text is 14 px or larger; second lines, table cells, captions and code are 13 px, and no words are smaller. The monospaced face is for code and for the lettering on drawings, which has sizes of its own.
- A text control is 36 px tall for a pointer and answers a finger over 44 px.
- Sentence case. No uppercase labels, no bracketed codes, no status readouts.
- Corners are rounded and never close into a capsule. Navigation is plain words; only forms get boxed buttons.
- One sliding underline marks the chosen word in a row (`.g-tabs`, `src/lib/glass-tabs.ts`).
- Only `transform` and `opacity` animate. A press takes 100 ms, a hover 150 ms, a panel 260 ms; papers move on a spring of about 600 ms.
- Glass blurs what is behind it on `mid` and `high` graphics. On `low` and `min`, and where the browser or the visitor asks for less transparency, the pane is denser and has no blur.
- The glass pocket leans with a flat scale. On a dense screen Chrome cuts a backdrop blur short when its pane is turned in 3D.

- A turning planet stands inside each folder (2026-12-21). All planets in view are drawn by one hidden WebGL canvas from surfaces painted once, so a frame has no noise to compute. The frosted half behind the pocket is part of that drawing: a live blur over a moving picture would be redrawn every frame. With Movement off or reduced motion the planets hold still.

- Long reading stands on a glass sheet (2026-12-22): the company records, the case files, and the case files on the method page. Essays stood on one too until 2026-12-23 (ADR 0005). Tables, short lists and the plain documents (about, privacy, the server page) stay on the bare ground, so glass marks the text that is worth the time. Glass covers a little over a quarter of the inner pages.

## Consequences

- The command field, the status bar and the breadcrumb are gone. Search keeps every code they accepted.
- The **Ledger** at `/portfolio/` stays a table. On the home screen the same records are **Folders**.
- The tables at `/portfolio/`, `/tracks/` and `/links/` take the type and colours only.
- The hourglass left the site on 2026-12-22 and the home screen became a desktop (ADR 0003). The branch `archive/hourglass` keeps it.
