/** Emails about Academy course registrations. Kept free of server code. */
import { layout } from "@/lib/email/alerts";
import { renderCopy, type Copy } from "@/lib/email/templates";
import { attendModeLabel, learnerTypeLabel } from "@/lib/course-registrations";

export type CourseRegistrationEmail = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  whatsapp: boolean;
  attend_mode: string;
  learner_type: string;
  organisation: string | null;
  group_size: number;
  location: string | null;
  course: { slug: string; title: string; duration_text: string | null; fee: string | null };
  /** The chosen date, e.g. "Sat 13 Feb 2027 · 9:00am – 4:00pm · Accra", if any. */
  date?: string | null;
};

function courseRows(r: CourseRegistrationEmail): [string, string][] {
  const rows: [string, string][] = [["Course", r.course.title]];
  rows.push(["Date", r.date ?? "To be confirmed with you"]);
  if (r.course.duration_text) rows.push(["Duration", r.course.duration_text]);
  rows.push(["Attending", attendModeLabel(r.attend_mode)]);
  if (r.learner_type === "organisation") rows.push(["Organisation", `${r.organisation ?? "Your organisation"} (${r.group_size} ${r.group_size === 1 ? "person" : "people"})`]);
  if (r.course.fee) rows.push(["Fee", r.course.fee]);
  return rows;
}

/** To the person who registered. */
export function courseRegistrationConfirmation(r: CourseRegistrationEmail, site: string, copy?: Partial<Copy> | null) {
  const first = r.full_name.split(/\s+/)[0];
  const c = renderCopy("course_registration", copy, { first_name: first, course: r.course.title });
  const { html, text } = layout(
    c.heading,
    courseRows(r),
    { label: "See the course details", href: `${site}/academy/${r.course.slug}` },
    "Questions in the meantime? Reply to this email, or call or WhatsApp us. Payment details will follow when we confirm your place.",
    c.message,
  );
  return { subject: c.subject, html, text };
}

/** To the office. Contact details only; any notes are in the dashboard. */
export function courseRegistrationAlert(r: CourseRegistrationEmail, site: string) {
  const rows: [string, string][] = [
    ["Course", r.course.title],
    ["Date", r.date ?? "Any date / not chosen"],
    ["Name", r.full_name],
    ["Registering as", learnerTypeLabel(r.learner_type)],
  ];
  if (r.learner_type === "organisation") rows.push(["Organisation", `${r.organisation ?? "-"} (${r.group_size} people)`]);
  if (r.phone) rows.push(["Phone", `${r.phone}${r.whatsapp ? " (WhatsApp)" : ""}`]);
  if (r.email) rows.push(["Email", r.email]);
  if (r.location) rows.push(["Location", r.location]);
  rows.push(["Attending", attendModeLabel(r.attend_mode)]);
  const { html, text } = layout(
    `New course registration from ${r.full_name}`,
    rows,
    { label: "Open in the dashboard", href: `${site}/admin/learning/registrations?id=${r.id}` },
    "Sent automatically by the Chase Care website.",
  );
  return { subject: `New course registration: ${r.course.title} (${r.full_name})`, html, text, replyTo: r.email ?? undefined };
}
