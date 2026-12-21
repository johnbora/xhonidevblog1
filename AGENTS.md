# Repository Rules — xhonibora.com

## Presentation & Public Copy (`show-dont-label`)

Follow `C:\Users\xhoni\.agents\skills\show-dont-label\SKILL.md` and `GLOSSARY.md` on every edit:

- **Show the work; never narrate its ingredients.** No hex swatch labels, no font names, no theme/preset labels (`Flat v3`, `Option C`, `Nightfall`, `Sticky Studios`), no library versions, no `LAZY-LOADED` / `STATIC BUILD` / `NO TRACKING` tags on public pages or showcase plates.
- **Zero internal plumbing on public pages:** Never output local filesystem paths, Obsidian vault names or folder paths, board names, or word-count rubrics.
- **Zero self-referential or meta-portfolio copy:** Keep every project and company description plain, direct, and factual. Do not re-add `Watch Town`, `Stormwind Library`, or `XB-010`.
- **Pre-ship verification:** Run `pnpm test && pnpm build` and scan `dist/` with PowerShell `-LiteralPath` so bracket routes (`[track].astro`, `[...slug].astro`) are always audited.

## Testing and scope

Run the tests for what you changed, once. Run the full suite once at the end.
Don't benchmark, compare old and new, or re-run passing tests unless I ask.
Do what I asked. If you notice other work worth doing, list it at the end and leave it alone.
For a bug that's hard to reproduce, or a risky change like a migration, check as much as you need to.
