/**
 * Days of the year that the planets keep. All of it runs in the visitor's
 * browser, on the visitor's own date, so nothing has to be published when a
 * season starts or ends.
 */
export type Season = 'christmas';

/** The first Sunday of Advent: the fourth Sunday before Christmas Day. */
export function adventSunday(year: number): Date {
  const eve = new Date(year, 11, 24);
  return new Date(year, 11, 24 - eve.getDay() - 21);
}

/** The season a day falls in. Christmas runs from the first Sunday of Advent until the new year. */
export function seasonAt(day: Date): Season | null {
  return day >= adventSunday(day.getFullYear()) ? 'christmas' : null;
}

/** Today, or the day in the address: ?day=2027-07-04 shows a planet as it is on that day. */
export function today(search = location.search): Date {
  const asked = /^(\d{4})-(\d\d)-(\d\d)$/.exec(new URLSearchParams(search).get('day') ?? '');
  return asked ? new Date(Number(asked[1]), Number(asked[2]) - 1, Number(asked[3]), 12) : new Date();
}
