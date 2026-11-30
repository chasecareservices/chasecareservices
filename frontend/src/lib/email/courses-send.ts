import "server-only";
import { getEmailCopy } from "@/lib/email/copy";
import { courseRegistrationAlert, courseRegistrationConfirmation, type CourseRegistrationEmail } from "@/lib/email/courses";
import { ALERT_TOPICS, recipients, siteUrl } from "@/lib/email/notify";
import { sendEmail } from "@/lib/email/send";
import { sessionDates } from "@/lib/course-sessions";
import { formatMoney } from "@/lib/format";
import { createSecretClient } from "@/lib/supabase/server-auth";

const FIELDS = "id, full_name, email, phone, whatsapp, attend_mode, learner_type, organisation, group_size, location, course_id, session_id";

/**
 * Right after someone registers on the website: emails their confirmation and tells the
 * office, each at most once and only for a registration made in the last 15 minutes.
 */
export async function announceCourseRegistration(id: string) {
  const admin = createSecretClient();
  if (!admin) return;
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const now = new Date().toISOString();
  const [{ data: forPerson }, { data: forOffice }] = await Promise.all([
    admin.from("course_registrations").update({ confirmed_at: now }).eq("id", id).is("confirmed_at", null).gte("created_at", since).select(FIELDS).maybeSingle(),
    admin.from("course_registrations").update({ notified_at: now }).eq("id", id).is("notified_at", null).gte("created_at", since).select(FIELDS).maybeSingle(),
  ]);
  const r = forPerson ?? forOffice;
  if (!r) return;
  const [{ data: c }, { data: s }] = await Promise.all([
    admin.from("courses").select("slug, title, duration_text, fee_amount, fee_currency, venue").eq("id", r.course_id).single(),
    r.session_id ? admin.from("course_sessions").select("starts_on, ends_on, time_text, location").eq("id", r.session_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!c) return;
  const date = s ? [sessionDates(s.starts_on, s.ends_on), s.time_text, s.location || c.venue].filter(Boolean).join(" · ") : null;
  const data: CourseRegistrationEmail = {
    ...r,
    course: { slug: c.slug, title: c.title, duration_text: c.duration_text, fee: c.fee_amount != null ? formatMoney(c.fee_amount, c.fee_currency) : null },
    date,
  };
  const site = await siteUrl();
  await Promise.all([
    forPerson?.email ? sendEmail({ to: [forPerson.email], ...courseRegistrationConfirmation(data, site, await getEmailCopy("course_registration")) }) : null,
    forOffice ? recipients(admin, [ALERT_TOPICS.enquiries, "enquiry.course_registration"]).then((to) => (to.length ? sendEmail({ to, ...courseRegistrationAlert(data, site) }) : null)) : null,
  ]);
}
