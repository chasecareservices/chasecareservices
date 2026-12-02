"use server";

import { revalidatePath } from "next/cache";
import type { VisitLocation } from "@/lib/care";
import { requireWorker } from "@/lib/portal/session";

export type ArrivalResult = { error: string } | { arrivedAt: string; distanceM: number | null };

function friendly(message: string) {
  if (/not yours/i.test(message)) return "That visit isn't on your schedule. Please call the office.";
  if (/day of the visit/i.test(message)) return "You can only check in on the day of the visit.";
  if (/cancelled/i.test(message)) return "This visit was cancelled. Please call the office.";
  return "Your arrival couldn't be saved. Check your connection and try again.";
}

/** "I've arrived": records the time and (if the worker allowed it) the phone's location, once. */
export async function checkInVisit(shiftId: string, location: VisitLocation): Promise<ArrivalResult> {
  const worker = await requireWorker();
  const captured = location.status === "captured";
  const { data, error } = await worker.supabase.rpc("check_in_visit", {
    shift: shiftId,
    loc_status: location.status,
    ...(captured ? { lat: location.lat, lng: location.lng, accuracy: location.accuracy } : {}),
  });
  if (error) return { error: friendly(error.message) };
  revalidatePath("/portal");
  const row = data?.[0];
  return { arrivedAt: row?.arrived_at ?? new Date().toISOString(), distanceM: row?.distance_m ?? null };
}
