"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/admin/session";
import { compliance, stateInline, type Credential } from "@/lib/credentials";
import { parseDates } from "@/lib/visit-dates";
import { sendPush } from "@/lib/push";
import { visitCancelledMessage, visitsBookedMessage } from "@/lib/push-messages";

type Result = { error: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Books visits on the chosen dates (weekdays in a range, plus dates added by hand), same times each day. */
export async function bookVisit(formData: FormData): Promise<Result> {
  const staff = await requirePermission("care_ops.edit");
  const client_id = String(formData.get("client_id") ?? "");
  const worker_id = String(formData.get("worker_id") ?? "");
  const start = String(formData.get("start_time") ?? "");
  const end = String(formData.get("end_time") ?? "");
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500) || null;
  if (!UUID.test(client_id)) return { error: "Choose the client." };
  if (!UUID.test(worker_id)) return { error: "Choose the care worker." };
  const picked = parseDates(String(formData.get("dates") ?? ""), new Date().toISOString().slice(0, 10));
  if ("error" in picked) return { error: picked.error };
  if (!TIME.test(start) || !TIME.test(end)) return { error: "Enter the start and finish times, like 09:00." };
  if (end <= start) return { error: "The finish time must be after the start time." };

  const rows = picked.dates.map((shift_date) => ({ client_id, worker_id, shift_date, start_time: start, end_time: end, notes, created_by: staff.user.id }));
  // Don't book someone who is off, or already at another visit at that time.
  const dates = rows.map((r) => r.shift_date);
  const [{ data: off }, { data: clashes }] = await Promise.all([
    staff.supabase.from("worker_time_off").select("starts_on, ends_on").eq("worker_id", worker_id).lte("starts_on", dates[dates.length - 1]).gte("ends_on", dates[0]),
    staff.supabase.from("care_shifts").select("shift_date, start_time, end_time").eq("worker_id", worker_id).neq("status", "cancelled").in("shift_date", dates).lt("start_time", end).gt("end_time", start),
  ]);
  const offDay = dates.find((d) => (off ?? []).some((o) => o.starts_on <= d && o.ends_on >= d));
  const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
  if (offDay) return { error: `This care worker is off on ${fmt(offDay)} (leave, sickness or training). Choose someone else, or remove the time off on their page first.` };
  // No placement without preparation: required documents must not have expired by the visit.
  const [{ data: creds }, { data: prof }] = await Promise.all([
    staff.supabase.from("worker_credentials").select("id, doc_type, title, reference, issued_on, expires_on, status, note, created_at").eq("worker_id", worker_id),
    staff.supabase.from("worker_profiles").select("skills").eq("worker_id", worker_id).maybeSingle(),
  ]);
  const lapsed = compliance((creds ?? []) as Credential[], prof?.skills ?? [], dates[dates.length - 1]).filter((r) => r.required && (r.state === "expired" || r.state === "rejected"));
  if (lapsed.length) {
    return { error: `This care worker can't be booked until their documents are renewed: ${lapsed.map((r) => `${r.label} (${stateInline(r)})`).join(", ")}. See Worker documents.` };
  }
  if (clashes?.length) {
    const c = clashes[0];
    return { error: `This care worker already has a visit on ${fmt(c.shift_date)}, ${c.start_time.slice(0, 5)}–${c.end_time.slice(0, 5)}. Choose another time or care worker.` };
  }

  const { error } = await staff.supabase.from("care_shifts").insert(rows);
  if (error) return { error: "The visit could not be booked. Please try again." };

  // Booking someone puts them on the client's care team, so they can see the care plan
  // and send reports. (Nothing to do separately on the client's page.)
  let teamNote = "";
  if (staff.can("clients.edit")) {
    const { data: before } = await staff.supabase
      .from("care_assignments")
      .select("is_active")
      .eq("client_id", client_id)
      .eq("worker_id", worker_id)
      .maybeSingle();
    if (!before?.is_active) {
      const { error: teamError } = await staff.supabase
        .from("care_assignments")
        .upsert({ client_id, worker_id, is_active: true }, { onConflict: "client_id,worker_id" });
      if (!teamError) teamNote = "&team=added";
    }
  }
  // Tell the care worker on their phone (if they switched notifications on).
  await sendPush([worker_id], "worker", visitsBookedMessage(picked.dates, start, end));
  revalidatePath("/admin/care-schedule");
  revalidatePath("/portal", "layout");
  redirect(`/admin/care-schedule?week=${picked.dates[0]}&saved=${rows.length}${teamNote}`);
}

export async function cancelVisit(formData: FormData): Promise<Result> {
  const staff = await requirePermission("care_ops.edit");
  const id = String(formData.get("id") ?? "");
  const week = String(formData.get("week") ?? "");
  const { data: shift, error } = await staff.supabase.from("care_shifts").update({ status: "cancelled" }).eq("id", id).select("worker_id, shift_date, start_time").maybeSingle();
  if (error) return { error: "The visit could not be cancelled." };
  if (shift && shift.shift_date >= new Date().toISOString().slice(0, 10)) await sendPush([shift.worker_id], "worker", visitCancelledMessage(shift.shift_date, shift.start_time));
  revalidatePath("/admin/care-schedule");
  revalidatePath("/portal", "layout");
  redirect(`/admin/care-schedule?week=${DATE.test(week) ? week : ""}&saved=cancelled`);
}
