"use client";

import { useState } from "react";
import { checkInVisit } from "@/app/portal/arrival-actions";
import { LOCATION_PROBLEMS, arrivalText, type VisitLocation } from "@/lib/care";

/**
 * "I've arrived": the care worker taps it when they start work at the client's
 * home. Records the time and the phone's location (with their permission).
 * If location is blocked, they can still check in; the office sees why.
 */
export function ArrivalCheckIn({ shiftId, clientName }: { shiftId: string; clientName: string }) {
  const [phase, setPhase] = useState<"idle" | "locating" | "saving">("idle");
  const [problem, setProblem] = useState<Exclude<VisitLocation["status"], "captured"> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function save(location: VisitLocation) {
    setPhase("saving");
    const result = await checkInVisit(shiftId, location);
    setPhase("idle");
    if ("error" in result) return setError(result.error);
    setDone(arrivalText(result.arrivedAt, location.status, result.distanceM));
  }

  function arrive() {
    setError(null);
    setProblem(null);
    if (!("geolocation" in navigator)) return setProblem("not_supported");
    setPhase("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        save({
          status: "captured",
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          captured_at: new Date(pos.timestamp || Date.now()).toISOString(),
        }),
      (err) => {
        setPhase("idle");
        setProblem(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  if (done) {
    return (
      <p role="status" className="mt-3 rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-900 ring-1 ring-green-300">
        ✓ {done}
      </p>
    );
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={arrive}
        disabled={phase !== "idle"}
        aria-label={`I've arrived at ${clientName}'s`}
        className="flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-5 font-semibold text-white hover:bg-brand-700 disabled:opacity-70"
      >
        {phase === "locating" ? "Finding your location…" : phase === "saving" ? "Saving…" : "📍 I've arrived – start visit"}
      </button>
      <p className="mt-1 text-center text-xs text-muted">Tap when you start work. Your location is recorded once, to confirm the visit.</p>
      {problem && (
        <div role="alert" className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-300">
          <p className="font-semibold">{LOCATION_PROBLEMS[problem]}.</p>
          <p className="mt-1">
            {problem === "denied" ? "Allow location for this site in your phone's settings and tap again, or" : "Move near a window or outside and tap again, or"}{" "}
            check in without a location (the office will see why).
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={arrive} className="min-h-11 rounded-full bg-brand-800 px-4 font-semibold text-white">
              Try again
            </button>
            <button type="button" onClick={() => save({ status: problem })} className="min-h-11 rounded-full px-4 font-semibold text-brand-800 ring-1 ring-brand-300">
              Check in without location
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
