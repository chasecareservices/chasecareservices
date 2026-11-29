"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/admin/session";
import { sendPush } from "@/lib/push";
import { familyUpdateMessage, reportReviewedMessage } from "@/lib/push-messages";
import { createSecretClient } from "@/lib/supabase/server-auth";

type Result = { error: string } | undefined;

export async function reviewReport(formData: FormData): Promise<Result> {
  const staff = await requirePermission("care_ops.edit");
  const id = String(formData.get("id") ?? "");
  const note = String(formData.get("office_note") ?? "").trim().slice(0, 2000);
  const { data: before } = await staff.supabase.from("care_reports").select("status").eq("id", id).maybeSingle();
  const { data, error } = await staff.supabase
    .from("care_reports")
    .update({ status: "reviewed", office_note: note || null })
    .eq("id", id)
    .select("id, worker_id, client_id, visit_date");
  if (error || !data?.length) return { error: "The report could not be updated. Please try again." };
  // Phone notifications: the care worker (report read) and the client's family (new update to see).
  const r = data[0];
  const db = before?.status === "reviewed" ? null : createSecretClient(); // only the first review notifies
  const { data: fam } = db ? await db.from("care_family_links").select("user_id").eq("client_id", r.client_id).eq("is_active", true) : { data: [] };
  if (db) await Promise.all([
    sendPush([r.worker_id], "worker", reportReviewedMessage(r.id, r.visit_date)),
    sendPush((fam ?? []).map((f) => f.user_id), "family", familyUpdateMessage(r.id, r.visit_date)),
  ]);
  revalidatePath("/admin", "layout");
  revalidatePath("/portal", "layout");
  redirect(`/admin/care-reports/${id}?saved=1`);
}

/** Set the client's home to where a report was written (when the office knows the visit was at home). */
export async function setHomeFromReport(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const reportId = String(formData.get("report_id") ?? "");
  const { data: r } = await staff.supabase
    .from("care_reports")
    .select("client_id, location_status, location_lat, location_lng")
    .eq("id", reportId)
    .maybeSingle();
  if (!r || r.location_status !== "captured" || r.location_lat == null || r.location_lng == null) return { error: "This report has no location to use." };
  const { error } = await staff.supabase.from("care_clients").update({ home_lat: r.location_lat, home_lng: r.location_lng }).eq("id", r.client_id);
  if (error) return { error: "The home location could not be saved. Please try again." };
  revalidatePath("/admin", "layout");
  redirect(`/admin/care-reports/${reportId}?saved=home`);
}
