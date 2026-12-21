# Glass Surfaces and Plain Type

The site was styled as a terminal: a condensed monospaced face, uppercase codes, a command field in the top bar, a status bar at the foot and hairline tables. It read as clutter. The home screen now uses one proportional sans face, sentence case and frosted glass, modelled on the look and motion of the Glass Folder component by Gelatin UI.

## Considered Options

- **Install the component (rejected):** Glass Folder is a paid item with a per-seat licence and needs React, Tailwind and Motion. This repository is public, so licensed source cannot be committed here, and the site ships no React.
- **Keep the terminal look and loosen the spacing (rejected):** The codes and bars were the clutter, more than the spacing.
- **Our own parts in plain CSS (chosen):** `src/styles/glass.css` and `src/components/glass/`, written from scratch from the published behaviour: tokens, timings and proportions. No runtime library.

## Rules

- Type is one sans family at 14 px or larger for anything that must be read. The monospaced face is for code and for the lettering on drawings.
- Sentence case. No uppercase labels, no bracketed codes, no status readouts.
- Corners are rounded and never close into a capsule. Navigation is plain words; only forms get boxed buttons.
- One sliding underline marks the chosen word in a row (`.g-tabs`, `src/lib/glass-tabs.ts`).
- Only `transform` and `opacity` animate. A press takes 100 ms, a hover 150 ms, a panel 260 ms; papers move on a spring of about 600 ms.
- Glass blurs what is behind it on `mid` and `high` graphics. On `low` and `min`, and where the browser or the visitor asks for less transparency, the pane is denser and has no blur.
- The glass pocket leans with a flat scale. On a dense screen Chrome cuts a backdrop blur short when its pane is turned in 3D.

- A turning planet stands inside each folder (2026-12-21). All planets in view are drawn by one hidden WebGL canvas from surfaces painted once, so a frame has no noise to compute. The frosted half behind the pocket is part of that drawing: a live blur over a moving picture would be redrawn every frame. With Movement off or reduced motion the planets hold still.

## Consequences

- The command field, the status bar and the breadcrumb are gone. Search keeps every code they accepted.
- The **Ledger** at `/portfolio/` stays a table. On the home screen the same records are **Folders**.
- Inner pages take the type, colours and top bar now; their tables and record sheets have not been rebuilt from the glass parts yet.
- The hourglass follows the same glass (2026-12-21): two large tubes, an empty glass body drawn on the lines of a blackletter X, and a sun at the waist whose burst is the one interaction. The sand, the stream, the orbiting planets, the chimes and the turning by hand were removed.
