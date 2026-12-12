import "server-only";
import { headers } from "next/headers";
import { agreementSentEmail, agreementSignedAlert, paymentReceiptEmail, assessmentAlert, careConcernAlert, enquiryAlert, incidentAlert, wellbeingAlert, wellbeingReplyAlert } from "@/lib/email/alerts";
import { kindLabel } from "@/lib/incidents";
import { sendEmail } from "@/lib/email/send";
import { sendPush } from "@/lib/push";
import { METHODS, balance, formatMoney, shortDate } from "@/lib/billing";
import { agreementSentMessage, paymentReceivedMessage } from "@/lib/push-messages";
import { createSecretClient } from "@/lib/supabase/server-auth";

/** Topics in notification_recipients. */
export const ALERT_TOPICS = { enquiries: "enquiry.all", careConcerns: "care.concerns", wellbeing: "wellbeing.requests", documents: "workforce.documents" } as const;

/** The site's own address, for links in emails. */
export async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

type Admin = NonNullable<ReturnType<typeof createSecretClient>>;

/** Who gets an alert: the recipients for these topics, or else the site's own email address. */
export async function recipients(admin: Admin, topics: string[]) {
  const { data } = await admin.from("notification_recipients").select("email").in("topic", topics);
  const list = [...new Set((data ?? []).map((r) => r.email.toLowerCase()))];
  if (list.length) return list;
  const { data: s } = await admin.from("site_settings").select("email").maybeSingle();
  return s?.email ? [s.email] : [];
}

/**
 * Emails the office about a new enquiry, once. Only enquiries made in the last
 * 15 minutes that haven't been announced count, so this can't be used to send
 * repeat emails. Returns quietly if email isn't set up.
 */
export async function notifyEnquiry(id: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { data: e } = await admin
    .from("enquiries")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", id)
    .is("notified_at", null)
    .gt("created_at", since)
    .select("id, enquiry_type, full_name, email, phone, country, subject")
    .maybeSingle();
  if (!e) return;
  const to = await recipients(admin, [ALERT_TOPICS.enquiries, `enquiry.${e.enquiry_type}`]);
  await sendEmail({ to, ...enquiryAlert(e, await siteUrl()) });
}

/** Emails the office when a care report has a concern ("keep an eye on it" or urgent). */
export async function notifyCareConcern(reportId: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const { data: r } = await admin
    .from("care_reports")
    .select("id, reference, concern_level, visit_date, client:care_clients(full_name, preferred_name), worker:profiles!care_reports_worker_id_fkey(full_name)")
    .eq("id", reportId)
    .maybeSingle();
  if (!r || r.concern_level === "none") return;
  const client = r.client as unknown as { full_name: string; preferred_name: string | null } | null;
  const worker = r.worker as unknown as { full_name: string | null } | null;
  const to = await recipients(admin, [ALERT_TOPICS.careConcerns]);
  await sendEmail({
    to,
    ...careConcernAlert(
      {
        id: r.id,
        reference: r.reference,
        concern_level: r.concern_level,
        visit_date: r.visit_date,
        client_name: client?.full_name ?? "a client",
        worker_name: worker?.full_name ?? "a care worker",
      },
      await siteUrl(),
    ),
  });
}

/** Emails the office about a new incident report (care concerns list). No details of what happened. */
export async function notifyIncident(id: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const { data: r } = await admin
    .from("care_incidents")
    .select("id, reference, severity, kind, occurred_at, client:care_clients(full_name), reporter:profiles!care_incidents_reported_by_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!r) return;
  const client = r.client as unknown as { full_name: string } | null;
  const reporter = r.reporter as unknown as { full_name: string | null } | null;
  const to = await recipients(admin, [ALERT_TOPICS.careConcerns]);
  await sendEmail({
    to,
    ...incidentAlert(
      {
        id: r.id,
        reference: r.reference,
        severity: r.severity,
        kind: kindLabel(r.kind),
        occurred_at: r.occurred_at,
        client_name: client?.full_name ?? "a client",
        reporter_name: reporter?.full_name ?? "a staff member",
      },
      await siteUrl(),
    ),
  });
}

/** Emails the wellbeing team about a new request: reference and urgency only. */
export async function notifyWellbeingRequest(id: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const { data: r } = await admin.from("wellbeing_requests").select("id, reference, urgency, created_at").eq("id", id).maybeSingle();
  if (!r || Date.now() - Date.parse(r.created_at) > 15 * 60_000) return;
  const to = await recipients(admin, [ALERT_TOPICS.wellbeing]);
  if (to.length) await sendEmail({ to, ...wellbeingAlert(r, await siteUrl()) });
}

/** Tells a care worker the wellbeing team has written to them (not what it says). */
export async function notifyWellbeingReply(requestId: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const { data: r } = await admin.from("wellbeing_requests").select("id, reference, worker_id").eq("id", requestId).maybeSingle();
  if (!r) return;
  const [{ data: user }, { data: profile }] = await Promise.all([
    admin.auth.admin.getUserById(r.worker_id),
    admin.from("profiles").select("full_name").eq("id", r.worker_id).maybeSingle(),
  ]);
  const email = user?.user?.email;
  if (!email) return;
  const firstName = (profile?.full_name ?? "").replace(/\s*\(.*\)$/, "").split(/\s+/)[0] || "there";
  await sendEmail({ to: [email], ...wellbeingReplyAlert({ id: r.id, reference: r.reference, first_name: firstName }, await siteUrl()) });
}

/** Emails the care managers when a nurse submits an assessment. */
export async function notifyAssessmentSubmitted(id: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const { data: a } = await admin
    .from("care_assessments")
    .select("id, person_name, template_name, submitted_at, status, assessor_name, nurse:profiles!care_assessments_assessor_id_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!a || a.status !== "submitted" || !a.submitted_at) return;
  const to = await recipients(admin, [ALERT_TOPICS.careConcerns]);
  const nurse = a.assessor_name ? `${a.assessor_name} (by link)` : ((a.nurse as { full_name: string | null } | null)?.full_name ?? "The nurse");
  await sendEmail({ to, ...assessmentAlert({ ...a, submitted_at: a.submitted_at, nurse_name: nurse }, await siteUrl()) });
}

/** Emails and notifies the family member that an agreement is ready to sign. */
export async function notifyAgreementSent(id: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const { data: a } = await admin.from("service_agreements").select("id, title, status, family_user_id, client:care_clients(full_name, preferred_name)").eq("id", id).maybeSingle();
  if (!a || a.status !== "sent" || !a.family_user_id) return;
  const client = a.client as { full_name: string; preferred_name: string | null } | null;
  const [{ data: user }, { data: profile }] = await Promise.all([
    admin.auth.admin.getUserById(a.family_user_id),
    admin.from("profiles").select("full_name").eq("id", a.family_user_id).maybeSingle(),
  ]);
  const email = user?.user?.email;
  const firstName = (profile?.full_name ?? "").split(/\s+/)[0] || "there";
  if (email) {
    await sendEmail({ to: [email], ...agreementSentEmail({ id: a.id, first_name: firstName, client_name: client?.preferred_name || client?.full_name || "your family member", title: a.title }, await siteUrl()) });
  }
  await sendPush([a.family_user_id], "family", agreementSentMessage(a.id));
}

/** Emails the care managers when a family member signs. */
export async function notifyAgreementSigned(id: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const { data: a } = await admin.from("service_agreements").select("id, title, status, signer_name, client:care_clients(full_name)").eq("id", id).maybeSingle();
  if (!a || a.status !== "signed") return;
  const to = await recipients(admin, [ALERT_TOPICS.careConcerns]);
  await sendEmail({ to, ...agreementSignedAlert({ id: a.id, title: a.title, signer_name: a.signer_name ?? "", client_name: (a.client as { full_name: string } | null)?.full_name ?? "" }, await siteUrl()) });
}

/** Sends the receipt to the family member who pays (email + phone), once per payment. */
export async function notifyPaymentReceived(id: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const { data: p } = await admin
    .from("care_payments")
    .select("id, receipt_number, amount, currency, method, paid_on, payer_user_id, emailed_at, voided_at, client:care_clients(full_name, preferred_name), bill:care_bills(amount, paid_amount, status, due_date)")
    .eq("id", id)
    .maybeSingle();
  if (!p || !p.payer_user_id || p.emailed_at || p.voided_at) return;
  const client = p.client as { full_name: string; preferred_name: string | null } | null;
  const bill = p.bill as { amount: number; paid_amount: number; status: string; due_date: string } | null;
  const left = bill ? balance(bill) : 0;
  const [{ data: user }, { data: profile }] = await Promise.all([
    admin.auth.admin.getUserById(p.payer_user_id),
    admin.from("profiles").select("full_name").eq("id", p.payer_user_id).maybeSingle(),
  ]);
  const email = user?.user?.email;
  const firstName = (profile?.full_name ?? "").replace(/\s*\(.*\)$/, "").split(/\s+/)[0] || "there";
  if (email) {
    const sent = await sendEmail({
      to: [email],
      ...paymentReceiptEmail(
        {
          first_name: firstName,
          client_name: client?.preferred_name || client?.full_name || "your family member",
          amount: formatMoney(p.amount, p.currency),
          receipt_number: p.receipt_number,
          paid_on: shortDate(p.paid_on),
          method: METHODS[p.method as keyof typeof METHODS] ?? p.method,
          left_to_pay: bill && left > 0 ? formatMoney(left, p.currency) : null,
        },
        await siteUrl(),
      ),
    });
    if (sent.sent) await admin.from("care_payments").update({ emailed_at: new Date().toISOString() }).eq("id", p.id);
  }
  await sendPush([p.payer_user_id], "family", paymentReceivedMessage(p.receipt_number));
}
