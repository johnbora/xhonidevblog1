/** Whether pictures may move by themselves. The visitor's switch, else their system setting. */
const KEY = 'xb-scene-prefs';
/** For browsers with storage off: the choice holds until the page is left. */
let here: boolean | undefined;
export const MOVEMENT_EVENT = 'xb-movement';

type Prefs = { movement?: boolean };

function read(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Prefs;
  } catch {
    return {};
  }
}

export function movementOn(): boolean {
  return here ?? read().movement ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function setMovement(on: boolean) {
  here = on;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), movement: on }));
  } catch {
    /* storage off */
  }
  window.dispatchEvent(new Event(MOVEMENT_EVENT));
}
