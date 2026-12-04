"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin/session";
import { siteUrl } from "@/lib/email/notify";
import { resendAccess as sendAccessEmail } from "@/lib/email/send-invite";
import type { InviteKind } from "@/lib/email/invite";
import { createSecretClient } from "@/lib/supabase/server-auth";

const UUID = /^[0-9a-f-]{36}$/;

/** Who may resend for each kind of account. */
const PERMISSION: Record<InviteKind, string> = {
  staff: "users.edit",
  worker: "workforce.edit",
  family: "clients.edit",
  learner: "academy.edit",
};

/**
 * "Resend invitation" (never signed in) or "Send a new password link" (already uses the account),
 * from Staff & roles, a care worker's page, a client's family list or a course's learners.
 * Checks that the person really belongs where the button was pressed.
 */
export async function resendAccess(formData: FormData): Promise<{ error: string } | undefined> {
  const kind = String(formData.get("kind") ?? "") as InviteKind;
  const userId = String(formData.get("user_id") ?? "");
  const context = String(formData.get("context_id") ?? "");
  const back = String(formData.get("back") ?? "");
  if (!(kind in PERMISSION) || !UUID.test(userId) || !back.startsWith("/admin/") || back.startsWith("//")) {
    return { error: "Something went wrong. Please reload the page." };
  }
  const staff = await requireStaff();
  if (!staff.can(PERMISSION[kind])) return { error: "You don't have permission to do this." };
  const admin = createSecretClient();
  if (!admin) return { error: "Emails can't be sent yet: the site's secret key is missing." };

  const [{ data: roles }, { data: staffRoles }, { data: profile }] = await Promise.all([
    admin.from("user_roles").select("role_key").eq("user_id", userId),
    admin.from("roles").select("key").eq("is_staff", true),
    admin.from("profiles").select("is_active").eq("id", userId).maybeSingle(),
  ]);
  const keys = new Set((roles ?? []).map((r) => r.role_key));
  const isStaff = (staffRoles ?? []).some((r) => keys.has(r.key));
  if (!profile) return { error: "This account wasn't found." };
  if (!profile.is_active) return { error: "This account is switched off. Switch it back on first." };
  // Staff accounts are only handled from Staff & roles, by people who manage staff.
  if (kind !== "staff" && isStaff) return { error: "This person is a staff member. Use Staff & roles to send them a link." };

  let clientName: string | null = null;
  if (kind === "staff" && !isStaff) return { error: "This person isn't a staff member." };
  if (kind === "worker" && !keys.has("worker")) return { error: "This person isn't a care worker." };
  if (kind === "family") {
    if (!UUID.test(context)) return { error: "Something went wrong. Please reload the page." };
    const [{ data: link }, { data: client }] = await Promise.all([
      staff.supabase.from("care_family_links").select("id, is_active").eq("client_id", context).eq("user_id", userId).maybeSingle(),
      staff.supabase.from("care_clients").select("full_name").eq("id", context).maybeSingle(),
    ]);
    if (!link || !client) return { error: "This family member isn't linked to the client." };
    if (!link.is_active) return { error: "Their family portal access is switched off. Switch it on first." };
    clientName = client.full_name;
  }
  if (kind === "learner") {
    if (!UUID.test(context)) return { error: "Something went wrong. Please reload the page." };
    const [{ data: enrolment }, { data: course }] = await Promise.all([
      staff.supabase.from("course_enrolments").select("id").eq("course_id", context).eq("user_id", userId).maybeSingle(),
      staff.supabase.from("courses").select("title").eq("id", context).maybeSingle(),
    ]);
    if (!enrolment || !course) return { error: "This learner isn't on the course." };
    clientName = course.title;
  }

  const result = await sendAccessEmail(admin, { userId, kind, redirectTo: `${await siteUrl()}/admin/set-password`, clientName });
  if ("error" in result) {
    return {
      error:
        result.error === "email-failed"
          ? "The email couldn't be sent. Check Site settings → Email alerts → Send a test email."
          : result.error === "not-found"
            ? "This account wasn't found."
            : "The email couldn't be sent. Please try again in a minute.",
    };
  }
  console.info(`[access] ${staff.user.id} sent a ${result.sent} link to ${userId}`);
  const [path, hash] = back.split("#");
  const join = path.includes("?") ? "&" : "?";
  redirect(`${path}${join}saved=${result.sent === "invite" ? "invite-resent" : "password-link"}${hash ? `#${hash}` : ""}`);
}
