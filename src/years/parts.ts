import { existsSync } from 'node:fs';

/**
 * What every year supplies in src/years/<year>/. The rest of the site takes
 * these by the alias @year and knows nothing of what is behind them.
 */
export const PARTS = [
  'Frame.astro', // the ground, the top bar and the main column
  'Home.astro', // the home screen: seven companies, seven destinations
  'CompanyView.astro', // one company, full size
  'RecordCard.astro', // one record in a row of others
  'ReadingSheet.astro', // what long text lies on
  'theme.css', // colour, type and surface; .glass is the raised surface
  'look.ts', // browser bar, share pictures
];

/** The folder of a year. A year with a part missing does not build. */
export function yearFolder(year: number): URL {
  const folder = new URL(`./${year}/`, import.meta.url);
  const missing = PARTS.filter((p) => !existsSync(new URL(p, folder)));
  if (missing.length) throw new Error(`src/years/${year}/ lacks ${missing.join(', ')}`);
  return folder;
}
