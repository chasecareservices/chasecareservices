import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { rebookAssessment, reviewAssessment, saveOfficeAnswers } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { AssessmentForm } from "@/components/assessments/AssessmentForm";
import { AssessmentStatusBadge } from "@/components/assessments/AssessmentStatusBadge";
import { Card, Notice, PageHeader, adminInput, formatDateTime } from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/session";
import { answerText, cleanAnswers, missingRequired, toSections } from "@/lib/assessments";

export const metadata = { title: "Assessment" };

const SAVED: Record<string, string> = {
  booked: "Visit booked. The nurse has been notified.",
  rebooked: "Visit changed. The nurse has been notified.",
  answers: "Answers saved.",
  approve: "Assessment approved.",
  return: "Sent back to the nurse with your note.",
  cancel: "Assessment cancelled.",
};

const ghanaParts = (iso: string | null) => (iso ? { date: iso.slice(0, 10), time: iso.slice(11, 16) } : { date: "", time: "10:00" });

export default async function AssessmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; edit?: string }> }) {
  const [{ id }, { saved, edit }] = await Promise.all([params, searchParams]);
  const staff = await requireStaff();
  if (!staff.can("clients.view") && !staff.can("care_ops.view")) redirect("/admin?denied=1");
  const { data: a } = await staff.supabase
    .from("care_assessments")
    .select(
      "*, assessor:profiles!care_assessments_assessor_id_fkey(full_name), submitter:profiles!care_assessments_submitted_by_fkey(full_name), approver:profiles!care_assessments_approved_by_fkey(full_name), enquiry:enquiries(id, full_name), client:care_clients(id, full_name)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();
  const name = (v: unknown) => (v as { full_name?: string } | null)?.full_name ?? null;
  const sections = toSections(a.sections);
  const answers = cleanAnswers(sections, a.answers);
  const missing = missingRequired(sections, answers);
  const canEdit = staff.can("clients.edit");
  const editing = canEdit && edit === "1" && ["booked", "in_progress", "submitted"].includes(a.status);
  const { data: workers } = canEdit && ["booked", "in_progress"].includes(a.status) ? await staff.supabase.rpc("list_care_workers") : { data: null };
  const enquiry = a.enquiry as unknown as { id: string; full_name: string } | null;
  const client = a.client as unknown as { id: string; full_name: string } | null;
  const visit = ghanaParts(a.visit_at);

  return (
    <>
      <p className="mb-4">
        <Link href="/admin/assessments" className="text-sm font-medium text-brand-700 underline">
          ← All assessments
        </Link>
      </p>
      {saved && SAVED[saved] && <Notice>{SAVED[saved]}</Notice>}
      <PageHeader
        title={a.person_name}
        intro={
          <>
            {a.template_name} (version {a.template_version})
            {enquiry && (
              <>
                {" · "}
                <Link href={`/admin/enquiries/${enquiry.id}`} className="text-brand-700 underline">
                  request from {enquiry.full_name}
                </Link>
              </>
            )}
            {client && (
              <>
                {" · "}
                <Link href={`/admin/care-clients/${client.id}`} className="text-brand-700 underline">
                  client record
                </Link>
              </>
            )}
          </>
        }
        actions={<AssessmentStatusBadge status={a.status} />}
      />

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {editing ? (
            <ActionForm action={saveOfficeAnswers} submitLabel="Save answers">
              <input type="hidden" name="id" value={a.id} />
              <AssessmentForm sections={sections} initialAnswers={answers} mode="office" />
            </ActionForm>
          ) : (
            <>
              {canEdit && ["booked", "in_progress", "submitted"].includes(a.status) && (
                <p className="text-sm">
                  <Link href={`/admin/assessments/${a.id}?edit=1`} className="font-semibold text-brand-700 underline">
                    Fill in or correct the answers
                  </Link>
                </p>
              )}
              {sections.map((s, si) => (
                <Card key={s.id} title={`${si + 1}. ${s.title}`}>
                  <dl className="space-y-3">
                    {s.questions.map((q) => {
                      const text = answerText(q, answers[q.id]);
                      return (
                        <div key={q.id}>
                          <dt className="text-sm text-muted">
                            {q.label}
                            {q.required && <span className="text-red-700"> *</span>}
                          </dt>
                          <dd className={`whitespace-pre-line ${text ? "text-ink" : "italic text-muted"}`}>{text || "Not answered"}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </Card>
              ))}
            </>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Visit">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-muted">Nurse</dt>
                <dd>{name(a.assessor) ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted">When</dt>
                <dd>{a.visit_at ? formatDateTime(a.visit_at) : "—"}</dd>
              </div>
              {a.visit_address && (
                <div>
                  <dt className="text-muted">Where</dt>
                  <dd>{a.visit_address}</dd>
                </div>
              )}
              {a.submitted_at && (
                <div>
                  <dt className="text-muted">Sent to the office</dt>
                  <dd>
                    {formatDateTime(a.submitted_at)}
                    {name(a.submitter) ? ` by ${name(a.submitter)}` : ""}
                  </dd>
                </div>
              )}
              {a.approved_at && (
                <div>
                  <dt className="text-muted">Approved</dt>
                  <dd>
                    {formatDateTime(a.approved_at)}
                    {name(a.approver) ? ` by ${name(a.approver)}` : ""}
                  </dd>
                </div>
              )}
              {a.office_notes && (
                <div>
                  <dt className="text-muted">Office note</dt>
                  <dd className="whitespace-pre-line">{a.office_notes}</dd>
                </div>
              )}
            </dl>
          </Card>

          {(a.nurse_signature || a.family_signature) && (
            <Card title="Signatures">
              <div className="space-y-4 text-sm">
                {a.nurse_signature && (
                  <figure>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.nurse_signature} alt={`Signature of ${name(a.submitter) ?? "the nurse"}`} className="h-24 w-full rounded-lg bg-white object-contain ring-1 ring-gray-200" />
                    <figcaption className="mt-1 text-muted">Nurse: {name(a.submitter) ?? name(a.assessor)}</figcaption>
                  </figure>
                )}
                {a.family_signature && (
                  <figure>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.family_signature} alt={`Signature of ${a.family_signer_name ?? "the family member"}`} className="h-24 w-full rounded-lg bg-white object-contain ring-1 ring-gray-200" />
                    <figcaption className="mt-1 text-muted">Family: {a.family_signer_name}</figcaption>
                  </figure>
                )}
              </div>
            </Card>
          )}

          {canEdit && a.status === "submitted" && (
            <Card title="Review">
              {missing.length > 0 && (
                <p className="mb-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-950">
                  {missing.length} required question{missing.length === 1 ? " is" : "s are"} not answered.
                </p>
              )}
              <ActionForm action={reviewAssessment} submitLabel="Confirm" inline>
                <input type="hidden" name="id" value={a.id} />
                <fieldset className="space-y-2 text-sm">
                  <legend className="sr-only">Decision</legend>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="decision" value="approve" defaultChecked className="h-4 w-4" /> Approve
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="decision" value="return" className="h-4 w-4" /> Send back to the nurse
                  </label>
                </fieldset>
                <label className="mt-3 block text-sm font-medium text-brand-900">
                  Note for the nurse (needed when sending back; replaces the office note)
                  <textarea name="office_notes" rows={3} maxLength={2000} className={adminInput} />
                </label>
              </ActionForm>
            </Card>
          )}

          {canEdit && ["booked", "in_progress"].includes(a.status) && (
            <Card title="Change the visit">
              <ActionForm action={rebookAssessment} submitLabel="Save changes" inline>
                <input type="hidden" name="id" value={a.id} />
                <label className="block text-sm font-medium text-brand-900">
                  Nurse
                  <select name="assessor_id" defaultValue={a.assessor_id ?? ""} className={adminInput}>
                    {(workers ?? [])
                      .filter((w) => w.is_active || w.id === a.assessor_id)
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.full_name}
                        </option>
                      ))}
                  </select>
                </label>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="text-sm font-medium text-brand-900">
                    Date
                    <input type="date" name="visit_date" required defaultValue={visit.date} className={adminInput} />
                  </label>
                  <label className="text-sm font-medium text-brand-900">
                    Time (Ghana)
                    <input type="time" name="visit_time" required defaultValue={visit.time} className={adminInput} />
                  </label>
                </div>
                <label className="mt-3 block text-sm font-medium text-brand-900">
                  Address
                  <input name="visit_address" maxLength={300} defaultValue={a.visit_address ?? ""} className={adminInput} />
                </label>
              </ActionForm>
            </Card>
          )}

          {canEdit && !["approved", "cancelled"].includes(a.status) && (
            <Card title="Cancel">
              <ActionForm action={reviewAssessment} submitLabel="Cancel this assessment" secondary confirm="Cancel this assessment? The nurse will no longer see it.">
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="decision" value="cancel" />
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
