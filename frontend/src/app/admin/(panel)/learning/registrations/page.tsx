import Link from "next/link";
import { ActionForm } from "@/components/admin/ActionForm";
import { Notice, PageHeader, adminButtonSecondary, adminInput, formatDateTime } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { REGISTRATION_STATUSES, attendModeLabel, isRegistrationStatus, learnerTypeLabel, professionLabel, statusLabel } from "@/lib/course-registrations";
import { sessionDates } from "@/lib/course-sessions";
import { phoneDigits, whatsappLink } from "@/lib/format";
import { enrolRegistration, updateRegistration } from "./actions";

export const metadata = { title: "Course registrations" };

type Props = { searchParams: Promise<{ course?: string; status?: string; saved?: string; id?: string }> };

const UUID = /^[0-9a-f-]{36}$/;
const OPEN = ["new", "contacted", "waitlist"];
const SAVED: Record<string, string> = {
  updated: "Saved.",
  enrolled: "Enrolled. They've been emailed that their course is ready.",
  invited: "Enrolled. They've been emailed an invitation to set up their ChaseCare Academy account.",
};
const TONE: Record<string, string> = {
  new: "bg-accent-100 text-accent-700",
  contacted: "bg-brand-100 text-brand-900",
  waitlist: "bg-brand-50 text-brand-900 ring-1 ring-brand-200",
  enrolled: "bg-green-100 text-green-900",
  cancelled: "bg-gray-100 text-gray-700",
};

export default async function CourseRegistrationsPage({ searchParams }: Props) {
  const params = await searchParams;
  const staff = await requirePermission("academy.view");
  const course = UUID.test(params.course ?? "") ? params.course : undefined;
  const status = params.status === "all" || isRegistrationStatus(params.status) ? params.status : "open";
  const canEdit = staff.can("academy.edit");
  const canEnrol = canEdit && staff.can("academy.create");

  let query = staff.supabase
    .from("course_registrations")
    .select("id, course_id, full_name, email, phone, whatsapp, attend_mode, learner_type, profession, organisation, group_size, location, needs, status, staff_note, created_at, session:course_sessions(starts_on, ends_on, time_text)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (course) query = query.eq("course_id", course);
  if (status === "open") query = query.in("status", OPEN);
  else if (status !== "all") query = query.eq("status", status);
  const [{ data: rows }, { data: courses }] = await Promise.all([
    query,
    staff.supabase.from("courses").select("id, title, online_enabled, sort_order").order("sort_order"),
  ]);
  const courseById = new Map((courses ?? []).map((c) => [c.id, c]));
  const groups = (courses ?? [])
    .map((c) => ({ course: c, rows: (rows ?? []).filter((r) => r.course_id === c.id) }))
    .filter((g) => g.rows.length);

  return (
    <>
      <PageHeader
        title="Course registrations"
        intro="People who registered for an Academy course on the website. Contact them to confirm their place, then mark them as enrolled (or enrol them on the online course with one click)."
        actions={
          <Link href="/admin/learning" className={adminButtonSecondary}>
            Courses &amp; learning
          </Link>
        }
      />
      {params.saved && SAVED[params.saved] && <Notice>{SAVED[params.saved]}</Notice>}

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 ring-1 ring-gray-200">
        <label className="text-sm font-medium text-brand-900">
          Course
          <select name="course" defaultValue={course ?? ""} className={`${adminInput} min-w-56`}>
            <option value="">All courses</option>
            {(courses ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-brand-900">
          Show
          <select name="status" defaultValue={status} className={adminInput}>
            <option value="open">Still to sort out (new, contacted, waiting list)</option>
            {REGISTRATION_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
            <option value="all">Everything</option>
          </select>
        </label>
        <button type="submit" className={adminButtonSecondary}>
          Show
        </button>
      </form>

      {groups.length === 0 && (
        <p className="rounded-2xl bg-white p-6 text-center text-muted ring-1 ring-gray-200">
          {status === "open" ? "No registrations waiting. New ones from the website will appear here." : "No registrations match."}
        </p>
      )}

      <div className="space-y-10">
        {groups.map(({ course: c, rows: list }) => (
          <section key={c.id} aria-labelledby={`c-${c.id}`}>
            <h2 id={`c-${c.id}`} className="mb-3 flex flex-wrap items-baseline gap-x-3 text-xl font-bold text-brand-900">
              {c.title}
              <span className="text-sm font-normal text-muted">
                {list.length} {list.length === 1 ? "registration" : "registrations"}
                {` · ${list.reduce((n, r) => n + r.group_size, 0)} people`}
                {c.online_enabled ? " · online learning on" : ""}
              </span>
            </h2>
            <ul className="space-y-3">
              {list.map((r) => {
                const online = courseById.get(r.course_id)?.online_enabled;
                return (
                  <li
                    key={r.id}
                    id={`r-${r.id}`}
                    className={`scroll-mt-24 rounded-2xl bg-white p-5 shadow-sm ring-1 ${params.id === r.id ? "ring-2 ring-brand-500" : "ring-gray-200"}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-semibold text-brand-900">{r.full_name}</p>
                        <p className="text-sm text-muted">
                          {learnerTypeLabel(r.learner_type)}
                          {r.profession && ` · ${professionLabel(r.profession)}`}
                          {r.learner_type === "organisation" && ` · ${r.organisation ?? "Organisation"} · ${r.group_size} people`}
                          {` · ${attendModeLabel(r.attend_mode)}`}
                          {r.location && ` · ${r.location}`}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-brand-800">
                          {r.session ? `Date: ${sessionDates(r.session.starts_on, r.session.ends_on)}${r.session.time_text ? ` · ${r.session.time_text}` : ""}` : "Date: any / not chosen"}
                        </p>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${TONE[r.status] ?? TONE.new}`}>{statusLabel(r.status)}</span>
                    </div>
                    <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                      {r.phone && (
                        <a href={`tel:${phoneDigits(r.phone)}`} className="font-semibold text-brand-800 underline underline-offset-4">
                          {r.phone}
                        </a>
                      )}
                      {r.phone && r.whatsapp && (
                        <a
                          href={whatsappLink(r.phone, `Hello ${r.full_name.split(/\s+/)[0]}, this is the ChaseCare Academy about your registration for ${c.title}.`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-green-800 underline underline-offset-4"
                        >
                          WhatsApp
                        </a>
                      )}
                      {r.email && (
                        <a href={`mailto:${r.email}`} className="font-semibold text-brand-800 underline underline-offset-4">
                          {r.email}
                        </a>
                      )}
                      <span className="text-muted">Registered {formatDateTime(r.created_at)}</span>
                    </p>
                    {r.needs && <p className="mt-3 whitespace-pre-line rounded-xl bg-brand-50 p-3 text-sm text-ink">{r.needs}</p>}

                    {canEdit ? (
                      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
                        <ActionForm action={updateRegistration} inline submitLabel="Save" className="grid gap-3 sm:grid-cols-[12rem_1fr] sm:items-end">
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="filter_course" value={course ?? ""} />
                          <input type="hidden" name="filter_status" value={status === "open" ? "" : status} />
                          <label className="text-sm font-medium text-brand-900">
                            Status
                            <select name="status" defaultValue={r.status} className={adminInput}>
                              {REGISTRATION_STATUSES.map((s) => (
                                <option key={s.value} value={s.value}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-sm font-medium text-brand-900">
                            Office note
                            <input name="staff_note" defaultValue={r.staff_note ?? ""} maxLength={2000} placeholder="e.g. Called 2 Dec, paying on the day" className={adminInput} />
                          </label>
                        </ActionForm>
                        {canEnrol && online && r.email && r.status !== "enrolled" && r.status !== "cancelled" && (
                          <ActionForm action={enrolRegistration} inline submitLabel="Enrol on online course" pendingLabel="Enrolling…">
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="filter_course" value={course ?? ""} />
                            <input type="hidden" name="filter_status" value={status === "open" ? "" : status} />
                          </ActionForm>
                        )}
                      </div>
                    ) : (
                      r.staff_note && <p className="mt-3 text-sm text-muted">Office note: {r.staff_note}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
