# One Column for an Entry

An essay stood on a glass sheet at the left of the page, with a small title and a contents list at the right. The page now follows the layout of Marco Fugaro's article on [precomputed radiance transfer](https://marcofuga.ro/articles/indirect-lighting-with-precomputed-radiance-transfer-in-webgpu/): one narrow column in the middle, a large title, and pictures that step out of the column by the same amount on both sides. Entries under `/notes/` and `/journal/` share it.

## Rules

- The numbers are at the top of `src/styles/entry.css`: text 672 px wide, pictures 1024 px, title 30 to 56 px, text 17 to 18 px on lines of 1.65. Change the page there.
- Colour and typeface come from the year's `theme.css`, so an entry changes with the year. Only the proportions come from the reference: its yellow ground, monospaced headings and capsule buttons stay out (ADR 0002).
- The text column has no glass and no contents list. Code keeps its pane.
- A writer uses plain Markdown. `src/lib/figures.ts` makes the figures, captions, split pictures and wide tables from it.
- What is too wide (code, tables, formulas) scrolls by itself. The page never scrolls sideways.
