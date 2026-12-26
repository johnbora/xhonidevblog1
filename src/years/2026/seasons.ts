/**
 * Days of the year that the planets keep. All of it runs in the visitor's
 * browser, on the visitor's own date, and works for any year, so nothing has
 * to be published when a season starts or ends.
 */
import type { World } from './planets/worlds.ts';

/** What a planet can show (planets/pageant.ts). */
export type Show =
  | 'santa' | 'bonfires' // McLean's Hearth
  | 'flags' | 'blossom' | 'fireworks' // Silver Properties
  | 'cleanup' // Reduced
  | 'roses' | 'houses' // RoseCloud
  | 'tartans' | 'stags' // Antlerthorne
  | 'signals' // Agency Interregnum
  | 'fleet'; // ALTUS Mare

export interface Holiday {
  name: string;
  world: World;
  shows: Show[];
  /** First and last day in a year, both kept in full. */
  days(year: number): [Date, Date];
}

const DAY = 86_400_000;
const on = (year: number, month: number, day: number) => new Date(year, month - 1, day);
const days = (from: [number, number], to = from) => (year: number): [Date, Date] => [on(year, ...from), on(year, ...to)];

/** The nth given weekday of a month. 0 is Sunday. */
export function nth(n: number, weekday: number, year: number, month: number): Date {
  const first = on(year, month, 1).getDay();
  return on(year, month, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

/** The first Sunday of Advent: the fourth Sunday before Christmas Day. */
export function adventSunday(year: number): Date {
  return on(year, 12, 24 - on(year, 12, 24).getDay() - 21);
}

/**
 * Meeus, Astronomical Algorithms, table 27.B: the mean equinoxes and solstices
 * as Julian days, by thousands of years from 2000. Good to about 20 minutes.
 */
const TURNS = {
  march: [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
  june: [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
  september: [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
  december: [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
};

/** The moment of an equinox or a solstice. */
export function turnOfYear(which: keyof typeof TURNS, year: number): Date {
  const y = (year - 2000) / 1000;
  const julian = TURNS[which].reduce((sum, c, power) => sum + c * y ** power, 0);
  return new Date((julian - 2440587.5) * DAY);
}

/** The day of the turn, where the visitor is, with the day before and the day after. */
const about = (which: keyof typeof TURNS) => (year: number): [Date, Date] => {
  const t = turnOfYear(which, year);
  const [m, d] = [t.getMonth() + 1, t.getDate()];
  return [on(year, m, d - 1), on(year, m, d + 1)];
};

export const HOLIDAYS: Holiday[] = [
  // McLean's Hearth: heat.
  { name: 'Christmas', world: 'ice', shows: ['santa'], days: (y) => [adventSunday(y), on(y, 12, 31)] },
  { name: 'Spring equinox', world: 'ice', shows: ['bonfires'], days: about('march') },
  // The old midsummer fires burn on St John's Eve, June 23.
  { name: 'Midsummer', world: 'ice', shows: ['bonfires'], days: (y) => [about('june')(y)[0], on(y, 6, 24)] },
  { name: 'Autumn equinox', world: 'ice', shows: ['bonfires'], days: about('september') },
  { name: 'Winter solstice', world: 'ice', shows: ['bonfires'], days: about('december') },

  // Silver Properties: Washington. The federal holiday to the birthday itself.
  { name: "Washington's Birthday", world: 'capital', shows: ['flags'], days: (y) => [nth(3, 1, y, 2), on(y, 2, 22)] },
  // The festival's own dates for 2027. They differ by a day or two in other years.
  { name: 'National Cherry Blossom Festival', world: 'capital', shows: ['blossom'], days: days([3, 20], [4, 11]) },
  { name: 'DC Emancipation Day', world: 'capital', shows: ['fireworks'], days: days([4, 16]) },
  { name: 'Independence Day', world: 'capital', shows: ['flags', 'fireworks'], days: days([7, 3], [7, 5]) },

  // Reduced: hauling.
  { name: 'Earth Day', world: 'sea', shows: ['cleanup'], days: days([4, 22]) },
  { name: 'World Oceans Day', world: 'sea', shows: ['cleanup'], days: days([6, 8]) },
  {
    name: 'International Coastal Cleanup',
    world: 'sea',
    shows: ['cleanup'],
    days: (y) => {
      const saturday = nth(3, 6, y, 9);
      return [saturday, on(y, 9, saturday.getDate() + 1)];
    },
  },

  // RoseCloud: roses and architecture.
  { name: 'National Rose Month', world: 'dusk', shows: ['roses'], days: days([6, 1], [6, 30]) },
  {
    name: 'World Architecture Day',
    world: 'dusk',
    shows: ['houses'],
    days: (y) => {
      const monday = nth(1, 1, y, 10);
      return [monday, on(y, 10, monday.getDate() + 6)];
    },
  },

  // Antlerthorne: the Highlands.
  { name: 'Tartan Day', world: 'highlands', shows: ['tartans'], days: days([4, 3], [4, 9]) },
  // The rut, up to the last day of the old stag season.
  { name: 'The red deer rut', world: 'highlands', shows: ['stags'], days: days([9, 15], [10, 20]) },
  { name: "St Andrew's Day", world: 'highlands', shows: ['tartans'], days: days([11, 30]) },
  { name: 'Hogmanay', world: 'highlands', shows: ['bonfires', 'fireworks'], days: days([12, 30], [12, 31]) },
  { name: "New Year's Day", world: 'highlands', shows: ['bonfires', 'fireworks'], days: days([1, 1]) },

  // Agency Interregnum: signals.
  { name: 'World Radio Day', world: 'trench', shows: ['signals'], days: days([2, 13]) },
  { name: 'First ARPANET message, 1969', world: 'trench', shows: ['signals'], days: days([10, 29]) },
  { name: 'First signal across the Atlantic, 1901', world: 'trench', shows: ['signals'], days: days([12, 12]) },

  // ALTUS Mare: sea charts, and the Albanian coast.
  { name: 'World Hydrography Day', world: 'mare', shows: ['fleet'], days: days([6, 21]) },
  { name: 'Albanian Independence Day, Vlorë 1912', world: 'mare', shows: ['fleet'], days: days([11, 28]) },
];

/** The holidays a world keeps on a day. */
export function holidaysOn(world: World, day: Date): Holiday[] {
  const date = on(day.getFullYear(), day.getMonth() + 1, day.getDate());
  return HOLIDAYS.filter((h) => {
    if (h.world !== world) return false;
    const [first, last] = h.days(day.getFullYear());
    return date >= first && date <= last;
  });
}

/** What a world shows on a day; nothing on most days. */
export function showsOn(world: World, day: Date): Show[] {
  return [...new Set(holidaysOn(world, day).flatMap((h) => h.shows))];
}

/** How much daylight the shows leave: fires and fireworks are kept at night, but Santa has to be seen. */
export function daylight(shows: Show[]): number {
  if (shows.includes('santa')) return shows.includes('bonfires') ? 0.4 : 1;
  return shows.includes('fireworks') ? 0.1 : shows.includes('bonfires') ? 0.16 : 1;
}

/** Today, or the day in the address: ?day=2027-07-04 shows a planet as it is on that day. */
export function today(search = location.search): Date {
  const asked = /^(\d{4})-(\d\d)-(\d\d)$/.exec(new URLSearchParams(search).get('day') ?? '');
  return asked ? new Date(Number(asked[1]), Number(asked[2]) - 1, Number(asked[3]), 12) : new Date();
}
