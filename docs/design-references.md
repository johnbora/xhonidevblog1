# Design references

Sites used as inspiration for XhoniBora.com. Ideas are adapted into the retro desktop theme; no assets, code or branding are copied.

| Site | What we took from it | Where it lives |
| --- | --- | --- |
| Windows 95-era desktops | Bevelled chrome, title bars, taskbar, Start menu | `src/layouts/BaseLayout.astro`, `src/components/desktop/` |
| SAP classic GUI (Tradeshow / Enjoy era), Trebuchet MS | Command field, navigator tree, grid tables, header-data forms, status bar | `Toolbar.astro`, `Navigator.astro`, `Notes.astro` |
| [landfall.com/blog](https://landfall.com/blog) | Text-first article index with stamp dates (`30 NOV 2026`), kicker over a large title, back links top and bottom, dark "Survey" scheme on `#0a0b0c` | `Notes.astro`, `NoteHeader.astro`, `global.css` (`[data-theme='survey']`) |
| [grgv.xyz](https://grgv.xyz/) | Compact `Mon YYYY Title` archive view, featured list on the home page, slash-separated contact line, projects with screenshots, share link on articles, "Updated" date and a "Built with" colophon | `Notes.astro` (List view), `pages/index.astro`, `pages/portfolio/`, `NoteLayout.astro`, Help menu |

## Notes

- landfall.com and grgv.xyz could not be opened in a browser from the build sandbox. Only page text and meta tags were read, so colours, fonts and spacing beyond what is listed above are our own.
- grgv.xyz credits Tachyons, Eleventy, and the Lausanne and Söhne typefaces. Those fonts are commercial; this site keeps Trebuchet MS and IBM Plex Mono.
