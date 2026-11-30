/** Wording for course dates. No server code: unit tested. */

const FMT = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "Sat 13 Feb 2027" (built from parts, so it reads the same in every browser). */
function day(d: string, withYear = true) {
  const parts = Object.fromEntries(FMT.formatToParts(new Date(`${d}T00:00:00Z`)).map((p) => [p.type, p.value]));
  return `${parts.weekday} ${parts.day} ${parts.month}${withYear ? ` ${parts.year}` : ""}`;
}

/** "Sat 14 Feb 2027", or "Sat 14 – Sun 15 Feb 2027" style ranges. */
export function sessionDates(startsOn: string, endsOn?: string | null): string {
  if (!endsOn || endsOn === startsOn) return day(startsOn);
  const sameYear = startsOn.slice(0, 4) === endsOn.slice(0, 4);
  return `${day(startsOn, !sameYear)} – ${day(endsOn)}`;
}

/** "3 places left", "1 place left", "Full", or null when there is no limit. */
export function placesLabel(placesLeft: number | null | undefined): string | null {
  if (placesLeft === null || placesLeft === undefined) return null;
  if (placesLeft <= 0) return "Full";
  return `${placesLeft} ${placesLeft === 1 ? "place" : "places"} left`;
}

export const DELIVERY_LABEL: Record<string, string> = { in_person: "In person", online: "Online", blended: "In person and online" };
