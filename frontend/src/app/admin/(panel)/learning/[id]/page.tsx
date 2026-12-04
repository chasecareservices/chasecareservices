import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteLesson, deleteQuestion, deleteSession, enrolLearner, recordPractical, saveCourseTrainers, saveLearningSettings, saveLesson, saveQuestion, saveSession, setEnrolmentStatus } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { LessonFields, QuestionFields } from "@/components/admin/LessonFields";
import { Card, Notice, PageHeader, adminInput, formatDateTime } from "@/components/admin/ui";
import { SessionFields } from "@/components/admin/SessionFields";
import { sessionDates } from "@/lib/course-sessions";
import { ACCESS_MESSAGES, ResendAccess } from "@/components/admin/ResendAccess";
import { requirePermission } from "@/lib/admin/session";
import { createSecretClient } from "@/lib/supabase/server-auth";
import { groupBySection, percent } from "@/lib/learning";
import { PROFESSIONS } from "@/lib/course-registrations";

export const metadata = { title: "Course" };

const SAVED: Record<string, string> = {
  ...ACCESS_MESSAGES,
  settings: "Settings saved.",
  lesson: "Lesson saved.",
  "lesson-added": "Lesson added.",
  "lesson-deleted": "Lesson deleted.",
  question: "Question saved.",
  "question-added": "Question added.",
  "question-deleted": "Question deleted.",
  invited: "Enrolled. They've been emailed an invitation to set their password and start the course.",
  enrolled: "Enrolled. They already had an account, so they've been emailed that the course is ready.",
  withdrawn: "Learner withdrawn from the course.",
  reenrolled: "Learner enrolled again.",
  date: "Date saved.",
  "date-added": "Date added. It now shows on the course page.",
  "date-deleted": "Date deleted.",
  trainers: "Trainers saved.",
  "practical-certified": "Practical signed off. The course is complete and the certificate has been issued.",
  "practical-passed": "Practical signed off. The certificate will be issued as soon as they pass the theory.",
  "practical-not-yet": "Practical result saved as \u201cnot yet\u201d. The certificate is held back until it's signed off.",
};

export default async function LearningCourseAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const { saved } = await searchParams;
  const staff = await requirePermission("academy.view");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sb = staff.supabase;
  const [{ data: c }, { data: lessons }, { data: questions }, { data: enrolments }] = await Promise.all([
    sb.from("courses").select("id, slug, title, status, online_enabled, self_enrol, pass_mark, cpd_hours, fee_amount, practical_required, practical_description, eligible_professions").eq("id", id).maybeSingle(),
    sb.from("course_lessons").select("*").eq("course_id", id).order("sort_order").order("created_at"),
    sb.from("course_quiz_questions").select("*").eq("course_id", id).order("sort_order").order("created_at"),
    sb.from("course_enrolments").select("id, user_id, status, source, enrolled_at, completed_at, theory_passed_at, practical_passed_at, practical_note").eq("course_id", id).order("enrolled_at", { ascending: false }),
  ]);
  if (!c) notFound();
  const [{ data: sessions }, { data: trainers }, { data: linked }, { data: sessionRegs }, { data: links }] = await Promise.all([
    sb.from("course_sessions").select("*").eq("course_id", id).order("starts_on"),
    sb.from("team_members").select("id, full_name, position, status").eq("kind", "trainer").order("sort_order").order("full_name"),
    sb.from("course_trainers").select("trainer_id").eq("course_id", id),
    sb.from("course_registrations").select("session_id, group_size, status").eq("course_id", id).not("session_id", "is", null).neq("status", "cancelled"),
    sb.from("course_links").select("whatsapp_group_url, materials_url").eq("course_id", id).maybeSingle(),
  ]);
  const taken = (sid: string) => (sessionRegs ?? []).filter((r) => r.session_id === sid).reduce((n, r) => n + r.group_size, 0);
  const linkedIds = new Set((linked ?? []).map((l) => l.trainer_id));
  const trainerName = new Map((trainers ?? []).map((t) => [t.id, t.full_name]));
  const today = new Date().toISOString().slice(0, 10);
  const userIds = (enrolments ?? []).map((e) => e.user_id);
  const enrolIds = (enrolments ?? []).map((e) => e.id);
  const lessonIds = (lessons ?? []).filter((l) => l.published).map((l) => l.id);
  const [{ data: people }, { data: progress }, { data: attempts }, { data: certs }] = userIds.length
    ? await Promise.all([
        sb.from("profiles").select("id, full_name").in("id", userIds),
        lessonIds.length ? sb.from("lesson_progress").select("user_id, lesson_id").in("lesson_id", lessonIds) : Promise.resolve({ data: [] as { user_id: string; lesson_id: string }[] }),
        sb.from("quiz_attempts").select("enrolment_id, score, total, passed, created_at").in("enrolment_id", enrolIds).order("created_at", { ascending: false }),
        sb.from("certificates").select("enrolment_id, number, revoked_at").in("enrolment_id", enrolIds),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  // Who has signed in (from the auth system, readable only with the secret key).
  const admin = createSecretClient();
  const signedIn = new Map<string, boolean>();
  if (admin && userIds.length) {
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    for (const u of data?.users ?? []) signedIn.set(u.id, !!u.last_sign_in_at);
  }
  const lessonChoices = (lessons ?? []).map((l) => ({ id: l.id, title: l.title }));
  const canEdit = staff.can("academy.edit");
  const canCreate = staff.can("academy.create");
  const canDelete = staff.can("academy.delete");

  return (
    <>
      <p className="mb-4">
        <Link href="/admin/learning" className="text-sm font-medium text-brand-700 underline">
          ← Courses &amp; learning
        </Link>
      </p>
      {saved && SAVED[saved] && <Notice>{SAVED[saved]}</Notice>}
      <PageHeader
        title={c.title}
        intro={`${(lessons ?? []).length} lessons · ${(questions ?? []).length} assessment questions · ${(enrolments ?? []).filter((e) => e.status !== "withdrawn").length} learners`}
        actions={
          c.status === "published" ? (
            <a href={`/academy/${c.slug}`} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-brand-700 underline">
              View course page
            </a>
          ) : null
        }
      />

      <div className="space-y-8">
        <Card title="Settings">
          {canEdit ? (
            <ActionForm action={saveLearningSettings} submitLabel="Save settings" inline>
              <input type="hidden" name="id" value={c.id} />
              <div className="grid gap-4 md:grid-cols-2">
                <fieldset className="space-y-2">
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" name="online_enabled" defaultChecked={c.online_enabled} className="h-5 w-5 accent-brand-800" />
                    <span>
                      <strong>Online course is on</strong>: enrolled learners can study it, and the lesson list shows on the course page
                    </span>
                  </label>
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" name="self_enrol" defaultChecked={c.self_enrol} className="h-5 w-5 accent-brand-800" />
                    <span>
                      <strong>Open to all learners</strong>: anyone with a learner account can start it themselves{c.fee_amount ? " (paid courses: staff enrol only)" : ""}
                    </span>
                  </label>
                </fieldset>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm font-medium text-brand-900">
                    Pass mark (%)
                    <input name="pass_mark" type="number" min={1} max={100} defaultValue={c.pass_mark} className={adminInput} />
                  </label>
                  <label className="text-sm font-medium text-brand-900">
                    CPD hours
                    <input name="cpd_hours" type="number" min={0} step="0.5" defaultValue={c.cpd_hours ?? ""} className={adminInput} />
                  </label>
                </div>
              </div>
              <div className="mt-4 rounded-xl bg-brand-50 p-4">
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" name="practical_required" defaultChecked={c.practical_required} className="h-5 w-5 accent-brand-800" />
                  <span>
                    <strong>Practical assessment needed</strong>: a trainer must sign off a practical (in person or by live video) before the certificate is issued. Use for First Aid, Manual Handling and other hands-on skills.
                  </span>
                </label>
                <label className="mt-3 block text-sm font-medium text-brand-900">
                  What the practical involves (shown to learners)
                  <input name="practical_description" maxLength={1000} defaultValue={c.practical_description ?? ""} placeholder="e.g. CPR on a manikin, the recovery position and helping someone who is choking, with the trainer" className={adminInput} />
                </label>
              </div>
              <div className="mt-4 grid gap-4 rounded-xl bg-brand-50 p-4 md:grid-cols-2">
                <fieldset className="md:col-span-2">
                  <legend className="text-sm font-semibold text-brand-900">Who can register</legend>
                  <p className="text-xs text-muted">Tick none to keep the course open to everyone.</p>
                  <div className="mt-2 flex flex-wrap gap-4">
                    {PROFESSIONS.map((p) => (
                      <label key={p.value} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="eligible_professions" value={p.value} defaultChecked={c.eligible_professions.includes(p.value)} className="h-5 w-5 accent-brand-800" />
                        Only {p.value === "health_worker" ? "professional health workers" : "teachers by profession"}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="text-sm font-medium text-brand-900">
                  Course WhatsApp group link
                  <input name="whatsapp_group_url" type="url" maxLength={300} defaultValue={links?.whatsapp_group_url ?? ""} placeholder="https://chat.whatsapp.com/…" className={adminInput} />
                  <span className="mt-1 block text-xs font-normal text-muted">In WhatsApp: group info → Invite via link → Copy link. Only enrolled learners see it.</span>
                </label>
                <label className="text-sm font-medium text-brand-900">
                  Course materials link (slides, handouts, recordings)
                  <input name="materials_url" type="url" maxLength={500} defaultValue={links?.materials_url ?? ""} placeholder="https://drive.google.com/…" className={adminInput} />
                  <span className="mt-1 block text-xs font-normal text-muted">e.g. a shared Google Drive folder. Only enrolled learners see it.</span>
                </label>
              </div>
              {c.status !== "published" && <p className="mt-3 text-sm text-amber-900">Note: the course page is {c.status}. Learners can still study it once enrolled.</p>}
            </ActionForm>
          ) : (
            <p className="text-sm">Online: {c.online_enabled ? "on" : "off"} · pass mark {c.pass_mark}%</p>
          )}
        </Card>

        <section id="dates" className="scroll-mt-24">
          <Card title="Dates">
            <p className="mb-4 text-sm text-muted">
              Upcoming dates show on the course page with the places left, and people can choose one when they register. Past, closed and cancelled dates are hidden from the website.
            </p>
            {(sessions ?? []).length > 0 ? (
              <ul className="mb-6 divide-y divide-gray-100 rounded-xl ring-1 ring-gray-200">
                {(sessions ?? []).map((s) => {
                  const used = taken(s.id);
                  const past = s.starts_on < today;
                  return (
                    <li key={s.id} className="p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-semibold text-brand-900">
                          {sessionDates(s.starts_on, s.ends_on)}
                          {s.time_text && <span className="font-normal text-muted"> · {s.time_text}</span>}
                        </p>
                        <p className="text-sm">
                          <span className={past || s.status !== "open" ? "text-muted" : "font-semibold text-green-800"}>
                            {past ? "Past" : s.status === "open" ? "Open" : s.status === "closed" ? "Closed" : "Cancelled"}
                          </span>
                          {" · "}
                          {s.places ? `${used} of ${s.places} places taken` : `${used} registered (no limit)`}
                        </p>
                      </div>
                      <p className="mt-1 text-sm text-muted">
                        {[s.location || "Usual venue", s.delivery === "in_person" ? "In person" : s.delivery === "online" ? "Online" : "Blended", s.trainer_id ? trainerName.get(s.trainer_id) : null, s.note]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-4 text-sm">
                        <Link href={`/admin/learning/registrations?course=${c.id}&status=all`} className="font-semibold text-brand-700 underline">
                          Registrations
                        </Link>
                        {canEdit && (
                          <details>
                            <summary className="cursor-pointer font-semibold text-brand-700 underline">Edit</summary>
                            <div className="mt-3">
                              <ActionForm action={saveSession} submitLabel="Save date" inline>
                                <input type="hidden" name="course" value={c.id} />
                                <input type="hidden" name="session_id" value={s.id} />
                                <SessionFields session={s} trainers={trainers ?? []} />
                              </ActionForm>
                            </div>
                          </details>
                        )}
                        {canDelete && (
                          <ActionForm action={deleteSession} submitLabel="Delete" pendingLabel="Deleting…" secondary inline confirm="Delete this date? People who registered for it keep their registration, without a date.">
                            <input type="hidden" name="course" value={c.id} />
                            <input type="hidden" name="session_id" value={s.id} />
                          </ActionForm>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mb-6 text-sm text-amber-900">No dates yet. The course page says &ldquo;New dates coming soon&rdquo; and people can still register their interest.</p>
            )}
            {canCreate && (
              <details open={(sessions ?? []).length === 0}>
                <summary className="cursor-pointer font-semibold text-brand-800">+ Add a date</summary>
                <div className="mt-3">
                  <ActionForm action={saveSession} submitLabel="Add date" inline>
                    <input type="hidden" name="course" value={c.id} />
                    <SessionFields trainers={trainers ?? []} />
                  </ActionForm>
                </div>
              </details>
            )}
          </Card>
        </section>

        <section id="trainers" className="scroll-mt-24">
          <Card title="Trainers">
            <p className="mb-4 text-sm text-muted">
              Tick who teaches this course. Their photo, role, qualifications and short bio show on the course page. Add or edit trainer profiles in{" "}
              <Link href="/admin/content/team" className="font-semibold text-brand-700 underline">
                Team &amp; board
              </Link>{" "}
              (choose the group &ldquo;Trainer&rdquo;). Only published profiles show on the website.
            </p>
            {(trainers ?? []).length === 0 ? (
              <p className="text-sm text-amber-900">No trainer profiles yet.</p>
            ) : canEdit ? (
              <ActionForm action={saveCourseTrainers} submitLabel="Save trainers" inline>
                <input type="hidden" name="course" value={c.id} />
                <fieldset className="grid gap-2 sm:grid-cols-2">
                  <legend className="sr-only">Trainers for this course</legend>
                  {(trainers ?? []).map((t) => (
                    <label key={t.id} className="flex items-center gap-3 rounded-xl p-2 text-sm ring-1 ring-gray-200">
                      <input type="checkbox" name="trainer" value={t.id} defaultChecked={linkedIds.has(t.id)} className="h-5 w-5 accent-brand-800" />
                      <span>
                        <strong>{t.full_name}</strong>
                        {t.position && <span className="text-muted"> · {t.position}</span>}
                        {t.status !== "published" && <span className="text-amber-900"> · not published</span>}
                      </span>
                    </label>
                  ))}
                </fieldset>
              </ActionForm>
            ) : (
              <p className="text-sm">{(trainers ?? []).filter((t) => linkedIds.has(t.id)).map((t) => t.full_name).join(", ") || "None chosen"}</p>
            )}
          </Card>
        </section>

        <section id="lessons" className="scroll-mt-24">
          <Card title="Lessons">
            {groupBySection(lessons ?? []).map((g, gi) => (
              <div key={gi} className="mb-4">
                {g.section && <h3 className="mb-2 font-semibold text-brand-800">{g.section}</h3>}
                <ol className="space-y-2">
                  {g.lessons.map((l) => (
                    <li key={l.id} className="rounded-xl border border-gray-200">
                      <details>
                        <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3">
                          <span className="font-semibold text-brand-900">{l.title}</span>
                          <span className="text-xs text-muted">
                            #{l.sort_order}
                            {l.minutes ? ` · ${l.minutes} min` : ""}
                            {l.video_url ? " · video" : ""}
                            {l.resource_url ? " · handout" : ""}
                          </span>
                          {!l.published && <span className="rounded-full bg-gray-100 px-2 text-xs font-semibold text-gray-700">Hidden</span>}
                        </summary>
                        <div className="border-t border-gray-200 p-4">
                          {canEdit ? (
                            <ActionForm action={saveLesson} submitLabel="Save lesson" inline>
                              <input type="hidden" name="course" value={c.id} />
                              <input type="hidden" name="lesson" value={l.id} />
                              <LessonFields l={l} idPrefix={`l-${l.id}`} />
                            </ActionForm>
                          ) : (
                            <p className="whitespace-pre-line text-sm">{l.body}</p>
                          )}
                          {canDelete && (
                            <div className="mt-3">
                              <ActionForm action={deleteLesson} submitLabel="Delete lesson" inline secondary confirm={`Delete “${l.title}”? Learners' progress on it is lost.`}>
                                <input type="hidden" name="course" value={c.id} />
                                <input type="hidden" name="lesson" value={l.id} />
                              </ActionForm>
                            </div>
                          )}
                        </div>
                      </details>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {!lessons?.length && <p className="mb-4 text-sm text-muted">No lessons yet.</p>}
            {canCreate && (
              <details className="mt-4 rounded-xl bg-brand-50 p-4" open={!lessons?.length}>
                <summary className="cursor-pointer font-semibold text-brand-800">Add a lesson</summary>
                <div className="mt-3">
                  <ActionForm action={saveLesson} submitLabel="Add lesson" inline>
                    <input type="hidden" name="course" value={c.id} />
                    <LessonFields idPrefix="new-lesson" l={{ section: lessons?.at(-1)?.section ?? "" }} />
                  </ActionForm>
                </div>
              </details>
            )}
          </Card>
        </section>

        <section id="assessment" className="scroll-mt-24">
          <Card title={`Assessment (pass mark ${c.pass_mark}%)`}>
            <p className="mb-4 text-sm text-muted">
              <strong>Final assessment</strong> questions are marked after the last lesson; without any, finishing the last lesson passes the theory. Learners see which answers they got wrong, and the correct answers and explanations only once they pass.{" "}
              <strong>Knowledge checks</strong> are practice questions shown at the end of a lesson, with instant feedback. Add a care scenario to make a question realistic.
            </p>
            <ol className="space-y-2">
              {(questions ?? []).map((q, i) => (
                <li key={q.id} className="rounded-xl border border-gray-200">
                  <details>
                    <summary className="cursor-pointer px-4 py-3">
                      <span className="font-semibold text-brand-900">
                        {i + 1}. {q.question}
                      </span>
                      <span className="block text-xs text-muted">
                        {q.lesson_id ? `Knowledge check after: ${(lessons ?? []).find((l) => l.id === q.lesson_id)?.title ?? "a lesson"}` : "Final assessment"}
                        {q.scenario ? " · with scenario" : ""} · Correct: {q.options[q.correct_option]}
                      </span>
                    </summary>
                    <div className="border-t border-gray-200 p-4">
                      {canEdit && (
                        <>
                          <ActionForm action={saveQuestion} submitLabel="Save question" inline>
                            <input type="hidden" name="course" value={c.id} />
                            <input type="hidden" name="question_id" value={q.id} />
                            <QuestionFields q={q} idPrefix={`q-${q.id}`} lessons={lessonChoices} />
                          </ActionForm>
                          <div className="mt-3">
                            <ActionForm action={deleteQuestion} submitLabel="Delete question" inline secondary confirm="Delete this question?">
                              <input type="hidden" name="course" value={c.id} />
                              <input type="hidden" name="question_id" value={q.id} />
                            </ActionForm>
                          </div>
                        </>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ol>
            {canEdit && (
              <details className="mt-4 rounded-xl bg-brand-50 p-4">
                <summary className="cursor-pointer font-semibold text-brand-800">Add a question</summary>
                <div className="mt-3">
                  <ActionForm action={saveQuestion} submitLabel="Add question" inline>
                    <input type="hidden" name="course" value={c.id} />
                    <QuestionFields idPrefix="new-q" q={{ sort_order: (questions?.length ?? 0) + 1 }} lessons={lessonChoices} />
                  </ActionForm>
                </div>
              </details>
            )}
          </Card>
        </section>

        <section id="learners" className="scroll-mt-24">
          <Card title="Learners">
            {canCreate && (
              <div className="mb-6 rounded-xl bg-brand-50 p-4">
                <h3 className="font-semibold text-brand-900">Enrol someone</h3>
                <p className="mb-3 text-sm text-muted">New people get an email to set their password. People who already have an account (e.g. care workers) are emailed that the course is ready.</p>
                <ActionForm action={enrolLearner} submitLabel="Enrol" pendingLabel="Enrolling…" inline>
                  <input type="hidden" name="course" value={c.id} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-medium text-brand-900">
                      Full name
                      <input name="full_name" required maxLength={120} className={adminInput} />
                    </label>
                    <label className="text-sm font-medium text-brand-900">
                      Email
                      <input name="email" type="email" required className={adminInput} />
                    </label>
                  </div>
                </ActionForm>
              </div>
            )}
            {enrolments?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead className="border-b border-gray-200 text-xs uppercase tracking-wide text-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-3">Learner</th>
                      <th scope="col" className="py-2 pr-3">Progress</th>
                      <th scope="col" className="py-2 pr-3">Assessment</th>
                      <th scope="col" className="py-2 pr-3">Status</th>
                      <th scope="col" className="py-2">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {enrolments.map((e) => {
                      const doneCount = (progress ?? []).filter((p) => p.user_id === e.user_id).length;
                      const last = (attempts ?? []).find((a) => a.enrolment_id === e.id);
                      const tries = (attempts ?? []).filter((a) => a.enrolment_id === e.id).length;
                      const cert = (certs ?? []).find((x) => x.enrolment_id === e.id);
                      return (
                        <tr key={e.id} className={e.status === "withdrawn" ? "text-muted" : ""}>
                          <td className="py-2 pr-3">
                            <span className="font-semibold">{people?.find((p) => p.id === e.user_id)?.full_name ?? "Learner"}</span>
                            <span className="block text-xs text-muted">
                              {e.source === "self" ? "Enrolled themselves" : "Enrolled by staff"} · {formatDateTime(e.enrolled_at)}
                            </span>
                            {signedIn.get(e.user_id) === false && <span className="mt-1 inline-block rounded-full bg-accent-100 px-2 py-0.5 text-xs font-semibold text-accent-700">Not signed in yet</span>}
                          </td>
                          <td className="py-2 pr-3">
                            {e.status === "completed" ? "100%" : `${percent(doneCount, lessonIds.length)}% (${doneCount}/${lessonIds.length})`}
                          </td>
                          <td className="py-2 pr-3">{last ? `${percent(last.score, last.total)}% ${last.passed ? "✓" : "✗"} · ${tries} ${tries === 1 ? "try" : "tries"}` : "—"}</td>
                          <td className="py-2 pr-3">
                            {e.status === "completed" ? (
                              <>
                                Completed {e.completed_at ? formatDateTime(e.completed_at) : ""}
                                {cert && (
                                  <a href={`/learn/certificates/${cert.number}`} className="block text-xs font-semibold text-brand-700 underline">
                                    {cert.number}
                                    {cert.revoked_at ? " (revoked)" : ""}
                                  </a>
                                )}
                              </>
                            ) : e.status === "withdrawn" ? (
                              "Withdrawn"
                            ) : e.theory_passed_at && c.practical_required && !e.practical_passed_at ? (
                              <span className="font-semibold text-amber-900">Theory passed · practical needed</span>
                            ) : (
                              "Learning"
                            )}
                            {c.practical_required && e.status !== "withdrawn" && (
                              <span className="block text-xs text-muted">
                                Practical: {e.practical_passed_at ? `signed off ${formatDateTime(e.practical_passed_at)}` : e.practical_note ? "not yet" : "not assessed"}
                                {e.practical_note ? ` · ${e.practical_note}` : ""}
                              </span>
                            )}
                            {canEdit && c.practical_required && e.status === "enrolled" && !e.practical_passed_at && (
                              <details className="mt-1">
                                <summary className="cursor-pointer text-xs font-semibold text-brand-700 underline">Record practical</summary>
                                <ActionForm action={recordPractical} submitLabel="Save result" inline className="mt-2 space-y-2">
                                  <input type="hidden" name="course" value={c.id} />
                                  <input type="hidden" name="enrolment" value={e.id} />
                                  <fieldset className="flex flex-wrap gap-3 text-sm">
                                    <legend className="sr-only">Result</legend>
                                    <label className="flex items-center gap-2">
                                      <input type="radio" name="result" value="passed" required className="h-4 w-4 accent-brand-800" /> Passed
                                    </label>
                                    <label className="flex items-center gap-2">
                                      <input type="radio" name="result" value="not_yet" className="h-4 w-4 accent-brand-800" /> Not yet
                                    </label>
                                  </fieldset>
                                  <input name="note" maxLength={1000} placeholder="Note, e.g. Confident CPR; practise hand position" className={adminInput} />
                                </ActionForm>
                              </details>
                            )}
                          </td>
                          <td className="space-y-2 py-2">
                            {canEdit && e.status !== "withdrawn" && signedIn.has(e.user_id) && (
                              <ResendAccess kind="learner" userId={e.user_id} contextId={c.id} signedIn={!!signedIn.get(e.user_id)} back={`/admin/learning/${c.id}#learners`} name={people?.find((p) => p.id === e.user_id)?.full_name ?? "this learner"} />
                            )}
                            {canEdit && e.status !== "completed" && (
                              <ActionForm action={setEnrolmentStatus} submitLabel={e.status === "withdrawn" ? "Enrol again" : "Withdraw"} inline secondary>
                                <input type="hidden" name="course" value={c.id} />
                                <input type="hidden" name="enrolment" value={e.id} />
                                <input type="hidden" name="status" value={e.status === "withdrawn" ? "enrolled" : "withdrawn"} />
                              </ActionForm>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted">Nobody is enrolled yet.</p>
            )}
          </Card>
        </section>
      </div>
    </>
  );
}
