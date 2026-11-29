import "server-only";
import type { requirePermission } from "@/lib/admin/session";
import { enrolledAlert } from "@/lib/email/alerts";
import { getEmailCopy } from "@/lib/email/copy";
import { siteUrl } from "@/lib/email/notify";
import { sendEmail } from "@/lib/email/send";
import { sendInvitation } from "@/lib/email/send-invite";
import { createSecretClient } from "@/lib/supabase/server-auth";

type Staff = Awaited<ReturnType<typeof requirePermission>>;

export type EnrolResult = { error: string } | { invited: boolean; userId: string };

/**
 * Enrols someone on an online course by email. Existing accounts are enrolled (and given the
 * Learner role if they have no learning role yet) and emailed; new people get a ChaseCare
 * Academy invitation. Used by the course page and by Course registrations.
 */
export async function enrolByEmail(staff: Staff, course: string, fullName: string, email: string): Promise<EnrolResult> {
  const admin = createSecretClient();
  if (!admin) return { error: "Enrolling isn't set up yet: the site's secret key is missing." };
  const { data: c } = await staff.supabase.from("courses").select("id, title, online_enabled").eq("id", course).maybeSingle();
  if (!c) return { error: "Course not found." };
  if (!c.online_enabled) return { error: "Turn on online learning for this course first (Online learning → the course → Settings)." };
  const site = await siteUrl();

  const { data: existing } = await admin.rpc("find_user_id_by_email", { lookup: email });
  let userId = typeof existing === "string" ? existing : null;
  let invited = false;
  if (!userId) {
    const invite = await sendInvitation(admin, { email, fullName, kind: "learner", redirectTo: `${site}/admin/set-password`, clientName: c.title });
    if ("error" in invite) {
      return { error: invite.error === "email-failed" ? "The invitation email couldn't be sent. Check Site settings → Email alerts → Send a test email." : "The invitation couldn't be sent. Please try again." };
    }
    userId = invite.userId;
    invited = true;
  }
  const { data: roles } = await admin.from("user_roles").select("role_key").eq("user_id", userId);
  if (!(roles ?? []).some((r) => ["learner", "worker", "professional"].includes(r.role_key))) {
    const { error } = await admin.from("user_roles").insert({ user_id: userId, role_key: "learner" });
    if (error) return { error: "The Learner role couldn't be added. Please try again." };
  }
  const { data: before } = await admin.from("course_enrolments").select("id, status").eq("course_id", course).eq("user_id", userId).maybeSingle();
  if (before && before.status !== "withdrawn") return { error: "They're already enrolled on this course." };
  const { error } = before
    ? await staff.supabase.from("course_enrolments").update({ status: "enrolled" }).eq("id", before.id)
    : await staff.supabase.from("course_enrolments").insert({ course_id: course, user_id: userId, source: "staff", enrolled_by: staff.user.id });
  if (error) return { error: "Couldn't enrol them. Please try again." };
  if (!invited) {
    const first = fullName.split(/\s+/)[0];
    await sendEmail({ to: [email], ...enrolledAlert({ first_name: first, course_title: c.title }, site, await getEmailCopy("course_ready")) }).catch(() => undefined);
  }
  return { invited, userId };
}
