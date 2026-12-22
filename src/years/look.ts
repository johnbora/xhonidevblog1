/** What every year's look.ts gives besides its pictures. */
export interface Look {
  /** Also the colour of the browser's own bar. */
  ground: string;
  ink: string;
  accent: string;
  /** The share pictures made in src/pages/og/. */
  share: { backdrop: string; edge: string; bar: string; quiet: string };
}
