"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { enrolByEmail } from "@/lib/admin/enrol";
import { requirePermission } from "@/lib/admin/session";
import { isRegistrationStatus } from "@/lib/course-registrations";

type Result = { error: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;

function back(formData: FormData, saved: string, id: string) {
  const sp = new URLSearchParams();
  const course = String(formData.get("filter_course") ?? "");
  const status = String(formData.get("filter_status") ?? "");
  if (UUID.test(course)) sp.set("course", course);
  if (status) sp.set("status", status);
  sp.set("saved", saved);
  sp.set("id", id);
  revalidatePath("/admin/learning/registrations");
  redirect(`/admin/learning/registrations?${sp}#r-${id}`);
}

/** Change a registration's status and the office's note. */
export async function updateRegistration(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.edit");
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("staff_note") ?? "").trim().slice(0, 2000) || null;
  if (!UUID.test(id) || !isRegistrationStatus(status)) return { error: "Something went wrong. Please reload the page." };
  const { error } = await staff.supabase.from("course_registrations").update({ status, staff_note: note }).eq("id", id);
  if (error) return { error: "Couldn't save. Please try again." };
  back(formData, "updated", id);
}

/** Enrol the person on the course's online learning (invites them if they have no account). */
export async function enrolRegistration(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.create");
  if (!staff.can("academy.edit")) return { error: "You need permission to edit Academy records." };
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Something went wrong. Please reload the page." };
  const { data: r } = await staff.supabase.from("course_registrations").select("id, course_id, full_name, email, status").eq("id", id).maybeSingle();
  if (!r) return { error: "Registration not found." };
  if (!r.email) return { error: "This person didn't give an email address. Ask them for one, then enrol them from the course's Learners section." };
  if (r.status === "enrolled") return { error: "They're already marked as enrolled." };
  const result = await enrolByEmail(staff, r.course_id, r.full_name, r.email);
  if ("error" in result) return result;
  const { error } = await staff.supabase.from("course_registrations").update({ status: "enrolled", enrolled_user_id: result.userId }).eq("id", id);
  if (error) return { error: "They were enrolled, but the registration couldn't be updated. Mark it as Enrolled." };
  revalidatePath(`/admin/learning/${r.course_id}`);
  back(formData, result.invited ? "invited" : "enrolled", id);
}
