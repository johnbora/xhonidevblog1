import { LIVE_URL, SITE_KEPT } from "../consts.ts";

/** Pages a kept copy may call its own: the look of its year. The rest are copies of live pages. */
const OWN = /^\/(companies\/.*)?$/;

export function isOwnPage(path: string, kept = SITE_KEPT): boolean {
  return !kept || OWN.test(path);
}

/** The address search engines should list for a page. */
export function originalOf(
  path: string,
  site: URL | undefined,
  kept = SITE_KEPT,
): URL {
  return new URL(path, isOwnPage(path, kept) ? site : LIVE_URL);
}
