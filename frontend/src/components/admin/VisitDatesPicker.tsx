"use client";

import { useMemo, useState } from "react";
import { adminInput } from "@/components/admin/ui";
import { MAX_RANGE_DAYS, MAX_VISITS, WEEKDAYS, addDays, chosenDates, datesInRange, daysBetween, isDate, shortDate, weekday } from "@/lib/visit-dates";

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const LONG = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const at = (d: string) => new Date(`${d}T00:00:00Z`);

/** The months (first day of each) from `from`'s month to `until`'s month. */
function monthsBetween(from: string, until: string) {
  const out: string[] = [];
  let m = `${from.slice(0, 7)}-01`;
  const last = `${until.slice(0, 7)}-01`;
  while (m <= last && out.length < 5) {
    out.push(m);
    const d = at(m);
    d.setUTCMonth(d.getUTCMonth() + 1);
    m = d.toISOString().slice(0, 10);
  }
  return out;
}

/**
 * Pick the dates of a care worker's visits: tick the weekdays they work between two dates,
 * then click dates on the calendar to add an extra visit or remove one (e.g. a public holiday).
 * Sends the chosen dates as `dates` (comma-separated).
 */
export function VisitDatesPicker({ today }: { today: string }) {
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState(addDays(today, 27));
  const [days, setDays] = useState<Set<number>>(() => new Set([weekday(today)]));
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [removed, setRemoved] = useState<Set<string>>(new Set());

  const rangeOk = isDate(from) && isDate(until) && until >= from && daysBetween(from, until) <= MAX_RANGE_DAYS;
  const pattern = useMemo(() => new Set(rangeOk ? datesInRange(from, until, days) : []), [from, until, days, rangeOk]);
  const dates = useMemo(() => (rangeOk ? chosenDates(from, until, days, added, removed) : []), [from, until, days, added, removed, rangeOk]);
  const chosen = new Set(dates);

  const toggleDay = (n: number) =>
    setDays((s) => {
      const next = new Set(s);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  const toggleDate = (d: string) => {
    if (pattern.has(d)) {
      setRemoved((s) => {
        const next = new Set(s);
        if (next.has(d)) next.delete(d);
        else next.add(d);
        return next;
      });
    } else {
      setAdded((s) => {
        const next = new Set(s);
        if (next.has(d)) next.delete(d);
        else next.add(d);
        return next;
      });
    }
  };

  const problem = !isDate(from) || !isDate(until)
    ? "Choose both dates."
    : until < from
      ? "The 'Until' date must be on or after the 'From' date."
      : daysBetween(from, until) > MAX_RANGE_DAYS
        ? "Book up to three months at a time."
        : dates.length > MAX_VISITS
          ? `That's ${dates.length} visits: book up to ${MAX_VISITS} at a time.`
          : null;

  return (
    <div className="space-y-3">
      <input type="hidden" name="dates" value={problem ? "" : dates.join(",")} />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm font-medium text-brand-900">
          From
          <input type="date" required min={today} value={from} onChange={(e) => setFrom(e.target.value)} className={adminInput} />
        </label>
        <label className="text-sm font-medium text-brand-900">
          Until
          <input type="date" required min={from || today} value={until} onChange={(e) => setUntil(e.target.value)} className={adminInput} />
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-brand-900">Days the care worker works</legend>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {WEEKDAYS.map((w) => (
            <label
              key={w.n}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl text-sm font-semibold ring-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600 ${
                days.has(w.n) ? "bg-brand-800 text-white ring-brand-800" : "bg-white text-brand-900 ring-gray-300 hover:ring-brand-400"
              }`}
            >
              <input type="checkbox" className="sr-only" checked={days.has(w.n)} onChange={() => toggleDay(w.n)} aria-label={w.long} />
              {w.short}
            </label>
          ))}
        </div>
      </fieldset>

      {rangeOk && (
        <div>
          <p className="text-sm font-medium text-brand-900">Check the dates</p>
          <p className="text-xs text-muted">Click a date to add an extra visit, or click a booked date to leave it out (e.g. a public holiday).</p>
          <div className="mt-2 space-y-3">
            {monthsBetween(from, until).map((m) => {
              const first = at(m);
              const lead = (first.getUTCDay() + 6) % 7;
              const next = new Date(first);
              next.setUTCMonth(next.getUTCMonth() + 1);
              const count = Math.round((next.getTime() - first.getTime()) / 86400_000);
              const cells = Array.from({ length: count }, (_, i) => addDays(m, i));
              return (
                <div key={m}>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{MONTH.format(first)}</p>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs" role="group" aria-label={MONTH.format(first)}>
                    {WEEKDAYS.map((w) => (
                      <span key={w.n} aria-hidden="true" className="text-muted">
                        {w.short.slice(0, 2)}
                      </span>
                    ))}
                    {Array.from({ length: lead }, (_, i) => (
                      <span key={`x${i}`} />
                    ))}
                    {cells.map((d) => {
                      const on = chosen.has(d);
                      const left = pattern.has(d) && removed.has(d);
                      const past = d < today;
                      return (
                        <button
                          key={d}
                          type="button"
                          disabled={past}
                          onClick={() => toggleDate(d)}
                          aria-pressed={on}
                          aria-label={`${LONG.format(at(d))}${on ? ", visit booked" : left ? ", left out" : ""}`}
                          className={`min-h-9 rounded-lg text-sm tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 ${
                            past
                              ? "cursor-not-allowed text-gray-300"
                              : on
                                ? "bg-brand-800 font-semibold text-white"
                                : left
                                  ? "text-muted line-through ring-1 ring-dashed ring-gray-400"
                                  : d >= from && d <= until
                                    ? "bg-brand-50 text-brand-900 hover:ring-1 hover:ring-brand-400"
                                    : "text-gray-700 hover:ring-1 hover:ring-brand-400"
                          }`}
                        >
                          {Number(d.slice(8))}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p role="status" className={`rounded-xl p-3 text-sm ${problem || !dates.length ? "bg-amber-50 text-amber-950" : "bg-brand-50 text-brand-900"}`}>
        {problem ??
          (dates.length
            ? `${dates.length} ${dates.length === 1 ? "visit" : "visits"}: ${dates.length <= 8 ? dates.map(shortDate).join(", ") : `${dates.slice(0, 6).map(shortDate).join(", ")} … ${shortDate(dates.at(-1)!)}`}`
            : "No dates chosen yet: tick a day or click a date.")}
      </p>
    </div>
  );
}
