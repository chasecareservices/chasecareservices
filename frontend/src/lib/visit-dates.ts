/** Choosing the dates of a care worker's visits: weekdays in a date range, plus dates added or removed by hand. */

export const MAX_VISITS = 100;
/** The longest range that can be booked in one go (about three months). */
export const MAX_RANGE_DAYS = 92;
export const WEEKDAYS = [
  { n: 1, short: "Mon", long: "Monday" },
  { n: 2, short: "Tue", long: "Tuesday" },
  { n: 3, short: "Wed", long: "Wednesday" },
  { n: 4, short: "Thu", long: "Thursday" },
  { n: 5, short: "Fri", long: "Friday" },
  { n: 6, short: "Sat", long: "Saturday" },
  { n: 7, short: "Sun", long: "Sunday" },
] as const;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86400_000;
const t = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const isDate = (d: string) => DATE.test(d) && !Number.isNaN(t(d)) && new Date(t(d)).toISOString().slice(0, 10) === d;
export const addDays = (d: string, n: number) => new Date(t(d) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((t(b) - t(a)) / DAY);
/** ISO weekday: 1 = Monday … 7 = Sunday (dates are in UTC, as Ghana is). */
export const weekday = (d: string) => ((new Date(t(d)).getUTCDay() + 6) % 7) + 1;

/** Every date from `from` to `until` (inclusive) that falls on one of `days`. */
export function datesInRange(from: string, until: string, days: Iterable<number>): string[] {
  const want = new Set(days);
  const out: string[] = [];
  if (!isDate(from) || !isDate(until) || until < from) return out;
  for (let d = from; d <= until; d = addDays(d, 1)) if (want.has(weekday(d))) out.push(d);
  return out;
}

/** The dates to book: the range's weekdays, minus those removed, plus those added; sorted, no repeats. */
export function chosenDates(from: string, until: string, days: Iterable<number>, added: Iterable<string>, removed: Iterable<string>): string[] {
  const off = new Set(removed);
  const all = new Set(datesInRange(from, until, days).filter((d) => !off.has(d)));
  for (const d of added) if (isDate(d) && !off.has(d)) all.add(d);
  return [...all].sort();
}

/** Checks a list of dates sent by the booking form. Returns the sorted dates or an error message. */
export function parseDates(raw: string, today: string): { dates: string[] } | { error: string } {
  const dates = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))].sort();
  if (!dates.length) return { error: "Choose at least one date for the visits." };
  if (dates.some((d) => !isDate(d))) return { error: "One of the dates isn't valid. Please choose the dates again." };
  if (dates[0] < today) return { error: "Visits can't be booked in the past." };
  if (dates.length > MAX_VISITS) return { error: `Book up to ${MAX_VISITS} visits at a time.` };
  if (daysBetween(dates[0], dates.at(-1)!) > MAX_RANGE_DAYS) return { error: "Book up to three months at a time." };
  return { dates };
}

/** "Tue 1 Dec" */
export const shortDate = (d: string) => new Date(t(d)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
