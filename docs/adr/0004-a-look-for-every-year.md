# A Look for Every Year

Each year of the site has a name, a subject and its own look. 2026 is the Year of Constellations, hence the planets. The content, the addresses and the ways of getting about do not change with the year.

## Rules

- `SITE_YEAR` picks the look; `src/consts.ts` holds the present one. The alias `@year` leads to `src/years/<year>/`.
- A year supplies the parts listed in `src/years/parts.ts`. A year that lacks one does not build.
- Nothing outside `src/years/<year>/` may import from it except through `@year`, and only those parts. Nothing in one year's folder may import from another's.
- Every home screen shows the seven companies and all of `DESTINATIONS` in `src/lib/destinations.ts` as plain links.
- `src/styles/` is permanent: sizes, motion timing, prose, controls. Colour, type and surface are in the year's `theme.css`.
- The frame keeps the ids of the top bar's buttons (`xb-move-btn`, `xb-sfx-btn`) and `data-open-cmd`; `BaseLayout.astro` and the search window work them.
- The live site carries two years of code at most: the present one and the next. A finished year's folder, its pictures in `public/` and its scripts go when its frozen copy stands at its own address.
- The name, question and thesis of a year are content: `src/content/years/<year>.md`.
- `tsconfig.json` names the present year for type checks. Change it together with `SITE_YEAR`.

## Keeping a finished year

1. Make a branch `kept/<year>` from the last commit of that year. It never changes again.
2. Build it in its own Vercel project with `SITE_KEPT=1`, `SITE_YEAR=<year>` and `SITE_URL=https://<year>.xhonibora.com`.
3. Put that address in `keptAt` in `src/content/years/<year>.md`.

`SITE_KEPT` takes out the contact form, the assistant server, the feed links and the Markdown copies. Contact, Privacy and the server page lead to the live site. The home screen and company pages are listed as the copy's own; every other page names its live twin as the original.

A company's page stands at `/companies/<company>/`, a name that fits any year. `/worlds/` redirects there.

## Considered Options

- **A theme switch in the browser (rejected):** every visitor would download every year, and a new year could only recolour the old arrangement.
- **A new repository each year (rejected):** the content would fork.
