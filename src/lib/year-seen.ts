/** Which year of the site this browser saw last. */
const KEY = 'xb-year';

/**
 * Remembers `now` and returns the earlier year to mention, or null.
 * It answers once: the next visit in the same year finds `now` already stored.
 */
export function noteYear(store: Pick<Storage, 'getItem' | 'setItem'>, now: number): number | null {
  try {
    const last = Number(store.getItem(KEY));
    if (last === now) return null;
    store.setItem(KEY, String(now));
    return Number.isInteger(last) && last > 0 && last < now ? last : null;
  } catch {
    return null;
  }
}
