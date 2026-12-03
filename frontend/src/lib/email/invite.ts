/**
 * Chase Care invitation emails (instead of the generic Supabase one), so the
 * person can see who it is from and what to do. No server code: unit tested.
 */

import { renderCopy, type Copy } from "@/lib/email/templates";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type InviteKind = "staff" | "worker" | "family" | "learner";

export function inviteEmail(p: { kind: InviteKind; name: string; link: string; clientName?: string | null; officePhone?: string | null; copy?: Partial<Copy> | null; reminder?: boolean }) {
  const first = p.name.trim().split(/\s+/)[0] || "there";
  const worker = p.kind === "worker";
  const staff = p.kind === "staff";
  const learner = p.kind === "learner";
  // For learners, clientName carries the course name.
  const c = renderCopy(`invite_${p.kind}`, p.copy, {
    first_name: first,
    client_name: p.clientName ?? "your loved one",
    course: p.clientName ?? "an online course",
  });
  // A resent invitation says so, so it isn't mistaken for a duplicate.
  const subject = p.reminder ? `Reminder: ${c.subject}` : c.subject;
  const intro = c.message;
  const steps = [
    "Tap the button below. It opens the Chase Care website.",
    "Choose a password (at least 10 characters, with capital and small letters and a number).",
    staff
      ? "Then set up two-step verification with an authenticator app. It keeps client records safe."
      : learner
      ? "You'll go straight to My learning, where your course is waiting. Bookmark it to come back."
      : worker
        ? "You'll go straight to your care worker portal. Save the page to your home screen."
        : "You'll go straight to the family portal. Bookmark it to come back.",
  ];
  const help = p.officePhone ? `Questions? Call the office on ${p.officePhone}.` : "Questions? Reply to this email.";

  const html = `<!doctype html><html><body style="margin:0;background:#f7f2fb;font-family:Arial,Helvetica,sans-serif;color:#1d1a22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:#3b0a5e;padding:18px 24px;color:#fff;font-weight:bold;letter-spacing:3px">CHASE <span style="color:#f89a00;font-weight:normal;letter-spacing:1px;font-size:13px">Care Services</span></td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.55">
<h1 style="margin:0 0 14px;font-size:21px;color:#3b0a5e">${esc(c.heading)}</h1>
<p style="margin:0 0 14px">${esc(intro)}</p>
<ol style="margin:0 0 6px;padding-left:20px">${steps.map((s) => `<li style="margin:0 0 6px">${esc(s)}</li>`).join("")}</ol>
<p style="margin:22px 0"><a href="${esc(p.link)}" style="display:inline-block;background:#f89a00;color:#1d0533;text-decoration:none;padding:13px 24px;border-radius:999px;font-weight:bold">Set up my account</a></p>
<p style="margin:0 0 8px;font-size:13px;color:#6b6475">${p.reminder ? "This replaces any earlier invitation email. " : ""}The button works once and expires in 24 hours. If it has expired, ask the office to send a new invitation.</p>
<p style="margin:0;font-size:13px;color:#6b6475">${esc(help)}</p>
</td></tr>
<tr><td style="padding:14px 24px;background:#faf7fc;font-size:12px;color:#6b6475">Chase Care Services · Ghana. If you weren't expecting this email, you can ignore it.</td></tr>
</table></td></tr></table></body></html>`;

  const text = `${c.heading}\n\n${intro}\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\nSet up my account: ${p.link}\n\n${p.reminder ? "This replaces any earlier invitation email. " : ""}The link works once and expires in 24 hours. If it has expired, ask the office to send a new invitation.\n${help}\n\nChase Care Services · Ghana. If you weren't expecting this email, you can ignore it.`;
  return { subject, html, text };
}

/** "Set a new password" email the office sends for someone who already uses their account. */
export function passwordLinkEmail(p: { name: string; link: string; officePhone?: string | null }) {
  const first = p.name.trim().split(/\s+/)[0] || "there";
  const help = p.officePhone ? `Questions? Call the office on ${p.officePhone}.` : "Questions? Reply to this email.";
  const subject = "Set a new password for your Chase Care account";
  const intro = "The Chase Care office has sent you a link to choose a new password. Your account and everything in it stay the same.";
  const html = `<!doctype html><html><body style="margin:0;background:#f7f2fb;font-family:Arial,Helvetica,sans-serif;color:#1d1a22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:#3b0a5e;padding:18px 24px;color:#fff;font-weight:bold;letter-spacing:3px">CHASE <span style="color:#f89a00;font-weight:normal;letter-spacing:1px;font-size:13px">Care Services</span></td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.55">
<h1 style="margin:0 0 14px;font-size:21px;color:#3b0a5e">Hello ${esc(first)}</h1>
<p style="margin:0 0 14px">${esc(intro)}</p>
<p style="margin:22px 0"><a href="${esc(p.link)}" style="display:inline-block;background:#f89a00;color:#1d0533;text-decoration:none;padding:13px 24px;border-radius:999px;font-weight:bold">Choose a new password</a></p>
<p style="margin:0 0 8px;font-size:13px;color:#6b6475">The button works once and expires in 24 hours. If you didn't ask the office for this, you can ignore it: your password hasn't changed.</p>
<p style="margin:0;font-size:13px;color:#6b6475">${esc(help)}</p>
</td></tr>
<tr><td style="padding:14px 24px;background:#faf7fc;font-size:12px;color:#6b6475">Chase Care Services · Ghana</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Hello ${first}\n\n${intro}\n\nChoose a new password: ${p.link}\n\nThe link works once and expires in 24 hours. If you didn't ask the office for this, you can ignore it: your password hasn't changed.\n${help}\n\nChase Care Services · Ghana`;
  return { subject, html, text };
}
