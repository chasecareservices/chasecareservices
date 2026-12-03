import "server-only";
import { getEmailCopy } from "@/lib/email/copy";
import type { createSecretClient } from "@/lib/supabase/server-auth";
import { inviteEmail, passwordLinkEmail, type InviteKind } from "@/lib/email/invite";
import { emailTransport, sendEmail } from "@/lib/email/send";

type Admin = NonNullable<ReturnType<typeof createSecretClient>>;
export type InviteResult = { userId: string } | { error: "exists" | "failed" | "email-failed" };

/**
 * Creates the account and emails a Chase Care invitation from the office mailbox.
 * Without email set up on the website, Supabase's own (plain) invitation is used.
 */
export async function sendInvitation(
  admin: Admin,
  p: { email: string; fullName: string; kind: InviteKind; redirectTo: string; clientName?: string | null },
): Promise<InviteResult> {
  if (!emailTransport()) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(p.email, { data: { full_name: p.fullName }, redirectTo: p.redirectTo });
    if (data?.user) return { userId: data.user.id };
    return { error: /already|registered|exists/i.test(error?.message ?? "") ? "exists" : "failed" };
  }

  const { data, error } = await admin.auth.admin.generateLink({
    type: "invite",
    email: p.email,
    options: { data: { full_name: p.fullName }, redirectTo: p.redirectTo },
  });
  if (!data?.user || !data.properties?.action_link) {
    return { error: /already|registered|exists/i.test(error?.message ?? "") ? "exists" : "failed" };
  }
  const { data: settings } = await admin.from("site_settings").select("phone").maybeSingle();
  const sent = await sendEmail({
    to: [p.email],
    ...inviteEmail({ kind: p.kind, name: p.fullName, link: data.properties.action_link, clientName: p.clientName, officePhone: settings?.phone, copy: await getEmailCopy(`invite_${p.kind}`) }),
  });
  if (!sent.sent) {
    // Don't leave an account nobody can get into: remove it so the office can try again.
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: "email-failed" };
  }
  return { userId: data.user.id };
}

export type ResendResult = { sent: "invite" | "password" } | { error: "not-found" | "failed" | "email-failed" };

/**
 * Sends someone a fresh link into their existing account. People who have never signed in get
 * the invitation again (marked as a reminder; the old link stops working). People who already
 * use the account get a "choose a new password" link instead.
 */
export async function resendAccess(
  admin: Admin,
  p: { userId: string; kind: InviteKind; redirectTo: string; clientName?: string | null },
): Promise<ResendResult> {
  const { data: got } = await admin.auth.admin.getUserById(p.userId);
  const user = got?.user;
  if (!user?.email) return { error: "not-found" };
  const { data: profile } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const fullName = profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? "";
  const neverSignedIn = !user.last_sign_in_at;

  if (!emailTransport()) {
    // No office mailbox on the website: Supabase sends its own plain emails.
    if (neverSignedIn) {
      const { error } = await admin.auth.admin.inviteUserByEmail(user.email, { data: { full_name: fullName }, redirectTo: p.redirectTo });
      if (!error) return { sent: "invite" };
    }
    const { error } = await admin.auth.resetPasswordForEmail(user.email, { redirectTo: p.redirectTo });
    return error ? { error: "failed" } : { sent: neverSignedIn ? "invite" : "password" };
  }

  // An invite link only works while the email address hasn't been confirmed; otherwise a
  // password link does the same job (both open "Choose a password").
  const invite = neverSignedIn
    ? (await admin.auth.admin.generateLink({ type: "invite", email: user.email, options: { data: { full_name: fullName }, redirectTo: p.redirectTo } })).data?.properties?.action_link
    : undefined;
  const link = invite ?? (await admin.auth.admin.generateLink({ type: "recovery", email: user.email, options: { redirectTo: p.redirectTo } })).data?.properties?.action_link;
  if (!link) return { error: "failed" };
  const { data: settings } = await admin.from("site_settings").select("phone").maybeSingle();
  // Someone who has never signed in gets the welcome email again, so they know what it's for.
  const email = neverSignedIn
    ? inviteEmail({ kind: p.kind, name: fullName, link, clientName: p.clientName, officePhone: settings?.phone, copy: await getEmailCopy(`invite_${p.kind}`), reminder: true })
    : passwordLinkEmail({ name: fullName, link, officePhone: settings?.phone });
  const sent = await sendEmail({ to: [user.email], ...email });
  if (!sent.sent) return { error: "email-failed" };
  return { sent: neverSignedIn ? "invite" : "password" };
}
