import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  emailAssessmentLink,
  linkAssessmentClient,
  makeAssessmentLink,
  rebookAssessment,
  stopAssessmentLink,
  reviewAssessment,
  saveOfficeAnswers,
  startCarePlan,
} from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { AssessmentForm } from "@/components/assessments/AssessmentForm";
import { AssessmentStatusBadge } from "@/components/assessments/AssessmentStatusBadge";
import {
  Card,
  Notice,
  PageHeader,
  adminInput,
  formatDateTime,
} from "@/components/admin/ui";
import { requireStaff } from "@/lib/admin/session";
import { CopyLink } from "@/components/flyers/CopyLink";
import { assessmentLinkUrl, linkMessage } from "@/lib/assessment-link";
import { siteUrl } from "@/lib/email/notify";
import {
  answerText,
  cleanAnswers,
  missingRequired,
  toSections,
} from "@/lib/assessments";

export const metadata = { title: "Assessment" };

const SAVED: Record<string, string> = {
  booked: "Visit booked. The nurse has been notified.",
  rebooked: "Visit changed. The nurse has been notified.",
  answers: "Answers saved.",
  approve: "Assessment approved.",
  return: "Sent back to the nurse with your note.",
  cancel: "Assessment cancelled.",
  linked: "Linked to the client record.",
  "booked-link": "Visit booked. Now send the link to the assessor (below).",
  "rebooked-link": "Visit changed. Send the link to the assessor (below) if they don't have it yet.",
  "return-link": "Sent back with your note. The old link no longer works: send the new link below to the assessor.",
  link: "New link made. Any old link no longer works.",
  "link-off": "Link turned off.",
  "link-emailed": "Link emailed.",
};

const ghanaParts = (iso: string | null) =>
  iso
    ? { date: iso.slice(0, 10), time: iso.slice(11, 16) }
    : { date: "", time: "10:00" };

export default async function AssessmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; edit?: string }>;
}) {
  const [{ id }, { saved, edit }] = await Promise.all([params, searchParams]);
  const staff = await requireStaff();
  if (!staff.can("clients.view") && !staff.can("care_ops.view"))
    redirect("/admin?denied=1");
  const { data: a } = await staff.supabase
    .from("care_assessments")
    .select(
      "*, assessor:profiles!care_assessments_assessor_id_fkey(full_name), submitter:profiles!care_assessments_submitted_by_fkey(full_name), approver:profiles!care_assessments_approved_by_fkey(full_name), enquiry:enquiries(id, full_name), client:care_clients(id, full_name)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();
  const name = (v: unknown) =>
    (v as { full_name?: string } | null)?.full_name ?? null;
  const sections = toSections(a.sections);
  const answers = cleanAnswers(sections, a.answers);
  const missing = missingRequired(sections, answers);
  const canEdit = staff.can("clients.edit");
  const linkUrl = a.link_token ? assessmentLinkUrl(await siteUrl(), a.link_token) : null;
  const editing =
    canEdit &&
    edit === "1" &&
    ["booked", "in_progress", "submitted"].includes(a.status);
  const { data: workers } =
    canEdit && ["booked", "in_progress"].includes(a.status)
      ? await staff.supabase.rpc("list_assessors")
      : { data: null };
  const enquiry = a.enquiry as unknown as {
    id: string;
    full_name: string;
  } | null;
  const client = a.client as unknown as {
    id: string;
    full_name: string;
  } | null;
  const visit = ghanaParts(a.visit_at);

  // After approval: client record, care plan, family login, agreement.
  const approved = a.status === "approved" && canEdit;
  const [
    { data: enquiryClient },
    { data: planTemplates },
    { data: plan },
    { data: familyLinks },
    { data: agreements },
    { data: clientChoices },
  ] = approved
    ? await Promise.all([
        enquiry && !client
          ? staff.supabase
              .from("care_clients")
              .select("id, full_name")
              .eq("source_enquiry_id", enquiry.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        staff.supabase
          .from("care_plan_templates")
          .select("id, name, service")
          .eq("is_active", true)
          .order("name"),
        client
          ? staff.supabase
              .from("care_plans")
              .select("client_id, updated_at")
              .eq("client_id", client.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        client
          ? staff.supabase
              .from("care_family_links")
              .select("id")
              .eq("client_id", client.id)
              .eq("is_active", true)
          : Promise.resolve({ data: null }),
        client
          ? staff.supabase
              .from("service_agreements")
              .select("id, status")
              .eq("client_id", client.id)
              .neq("status", "void")
          : Promise.resolve({ data: null }),
        !client && !enquiry
          ? staff.supabase
              .from("care_clients")
              .select("id, full_name")
              .eq("is_active", true)
              .order("full_name")
          : Promise.resolve({ data: null }),
      ])
    : [
        { data: null },
        { data: null },
        { data: null },
        { data: null },
        { data: null },
        { data: null },
      ];
  const signedAgreement = (agreements ?? []).find((x) => x.status === "signed");
  const openAgreement = (agreements ?? []).find((x) => x.status !== "signed");

  return (
    <>
      <p className="mb-4">
        <Link
          href="/admin/assessments"
          className="text-sm font-medium text-brand-700 underline"
        >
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
                <Link
                  href={`/admin/enquiries/${enquiry.id}`}
                  className="text-brand-700 underline"
                >
                  request from {enquiry.full_name}
                </Link>
              </>
            )}
            {client && (
              <>
                {" · "}
                <Link
                  href={`/admin/care-clients/${client.id}`}
                  className="text-brand-700 underline"
                >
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
              <AssessmentForm
                sections={sections}
                initialAnswers={answers}
                mode="office"
              />
            </ActionForm>
          ) : (
            <>
              {canEdit &&
                ["booked", "in_progress", "submitted"].includes(a.status) && (
                  <p className="text-sm">
                    <Link
                      href={`/admin/assessments/${a.id}?edit=1`}
                      className="font-semibold text-brand-700 underline"
                    >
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
                            {q.required && (
                              <span className="text-red-700"> *</span>
                            )}
                          </dt>
                          <dd
                            className={`whitespace-pre-line ${text ? "text-ink" : "italic text-muted"}`}
                          >
                            {text || "Not answered"}
                          </dd>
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
                <dt className="text-muted">Assessor</dt>
                <dd>
                  {name(a.assessor) ??
                    (a.assessor_name
                      ? `${a.assessor_name} (by link)`
                      : a.link_token
                        ? "By link (they enter their name)"
                        : "—")}
                </dd>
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

          {canEdit && ["booked", "in_progress"].includes(a.status) && !a.assessor_id && (
            <section id="link" className="scroll-mt-24">
              <Card title="Link for the assessor">
                {a.link_token && linkUrl ? (
                  <div className="space-y-4 text-sm">
                    <p>
                      The assessor opens this on their phone, enters their name, fills in the form and sends it to you. No password is needed, so send it only to them. It works until{" "}
                      {a.link_expires_at ? formatDateTime(a.link_expires_at) : "—"} and stops once the form is sent.
                    </p>
                    <CopyLink url={linkUrl} label="Link" />
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(linkMessage({ personName: a.person_name, visitAt: a.visit_at, url: linkUrl }))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center rounded-full bg-[#1f7a3d] px-4 font-semibold text-white hover:bg-[#17612f]"
                    >
                      Send on WhatsApp
                    </a>
                    <ActionForm action={emailAssessmentLink} submitLabel="Email the link" inline secondary>
                      <input type="hidden" name="id" value={a.id} />
                      <label className="block font-medium text-brand-900">
                        Or email it to
                        <input type="email" name="to" required maxLength={254} autoComplete="off" className={adminInput} />
                      </label>
                    </ActionForm>
                    <div className="flex flex-wrap gap-3 border-t border-gray-100 pt-3">
                      <ActionForm action={makeAssessmentLink} submitLabel="Make a new link" inline secondary confirm="Make a new link? The old one will stop working.">
                        <input type="hidden" name="id" value={a.id} />
                      </ActionForm>
                      <ActionForm action={stopAssessmentLink} submitLabel="Turn the link off" inline secondary confirm="Turn the link off? The assessor won't be able to open the form.">
                        <input type="hidden" name="id" value={a.id} />
                      </ActionForm>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 text-sm">
                    <p>There is no working link. Make one to send the form to the assessor by WhatsApp or email. They won&apos;t need a password.</p>
                    <ActionForm action={makeAssessmentLink} submitLabel="Make a link" inline>
                      <input type="hidden" name="id" value={a.id} />
                    </ActionForm>
                  </div>
                )}
              </Card>
            </section>
          )}

          {(a.nurse_signature || a.family_signature) && (
            <Card title="Signatures">
              <div className="space-y-4 text-sm">
                {a.nurse_signature && (
                  <figure>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={a.nurse_signature}
                      alt={`Signature of ${name(a.submitter) ?? a.assessor_name ?? "the assessor"}`}
                      className="h-24 w-full rounded-lg bg-white object-contain ring-1 ring-gray-200"
                    />
                    <figcaption className="mt-1 text-muted">
                      Assessor:{" "}
                      {name(a.submitter) ?? a.assessor_name ?? name(a.assessor)}
                    </figcaption>
                  </figure>
                )}
                {a.family_signature && (
                  <figure>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={a.family_signature}
                      alt={`Signature of ${a.family_signer_name ?? "the family member"}`}
                      className="h-24 w-full rounded-lg bg-white object-contain ring-1 ring-gray-200"
                    />
                    <figcaption className="mt-1 text-muted">
                      Family: {a.family_signer_name}
                    </figcaption>
                  </figure>
                )}
              </div>
            </Card>
          )}

          {approved && (
            <Card title="Next steps">
              <ol className="space-y-5 text-sm">
                <li>
                  <p className="font-semibold text-brand-900">
                    {client ? "✓ " : "1. "}Client record
                  </p>
                  {client ? (
                    <Link
                      href={`/admin/care-clients/${client.id}`}
                      className="text-brand-700 underline"
                    >
                      {client.full_name}
                    </Link>
                  ) : enquiryClient ? (
                    <ActionForm
                      action={linkAssessmentClient}
                      submitLabel={`Link to ${enquiryClient.full_name}`}
                      inline
                    >
                      <input type="hidden" name="id" value={a.id} />
                      <input
                        type="hidden"
                        name="client_id"
                        value={enquiryClient.id}
                      />
                    </ActionForm>
                  ) : enquiry ? (
                    <p className="text-muted">
                      When you agree to provide care,{" "}
                      <Link
                        href={`/admin/enquiries/${enquiry.id}#create-client`}
                        className="font-semibold text-brand-700 underline"
                      >
                        create the client from the request
                      </Link>
                      . This assessment is then linked automatically.
                    </p>
                  ) : (
                    <ActionForm
                      action={linkAssessmentClient}
                      submitLabel="Link"
                      inline
                    >
                      <input type="hidden" name="id" value={a.id} />
                      <select
                        name="client_id"
                        aria-label="Client"
                        className={adminInput}
                      >
                        {(clientChoices ?? []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.full_name}
                          </option>
                        ))}
                      </select>
                    </ActionForm>
                  )}
                </li>
                <li>
                  <p className="font-semibold text-brand-900">
                    {plan ? "✓ " : "2. "}Care plan
                  </p>
                  {!client ? (
                    <p className="text-muted">After the client record.</p>
                  ) : (
                    <ActionForm
                      action={startCarePlan}
                      submitLabel={
                        plan
                          ? "Write it again from this assessment"
                          : "Start the care plan"
                      }
                      inline
                    >
                      <input type="hidden" name="id" value={a.id} />
                      {plan && (
                        <p className="mb-2 text-muted">
                          A care plan exists (changed{" "}
                          {formatDateTime(plan.updated_at)}).
                        </p>
                      )}
                      <label className="block font-medium text-brand-900">
                        Care plan template
                        <select
                          name="template_id"
                          defaultValue={
                            (planTemplates ?? []).find(
                              (t) => t.service === a.service,
                            )?.id
                          }
                          className={adminInput}
                        >
                          {(planTemplates ?? []).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {plan && (
                        <label className="mt-2 flex items-center gap-2">
                          <input
                            type="checkbox"
                            name="replace"
                            className="h-4 w-4"
                          />{" "}
                          Replace the current care plan
                        </label>
                      )}
                    </ActionForm>
                  )}
                </li>
                <li>
                  <p className="font-semibold text-brand-900">
                    {familyLinks?.length ? "✓ " : "3. "}Family portal login
                  </p>
                  {client ? (
                    <Link
                      href={`/admin/care-clients/${client.id}#family`}
                      className="text-brand-700 underline"
                    >
                      {familyLinks?.length
                        ? `${familyLinks.length} family member${familyLinks.length === 1 ? "" : "s"} with access`
                        : "Invite the family member who pays"}
                    </Link>
                  ) : (
                    <p className="text-muted">After the client record.</p>
                  )}
                </li>
                <li>
                  <p className="font-semibold text-brand-900">
                    {signedAgreement ? "✓ " : "4. "}Service agreement
                  </p>
                  {!client ? (
                    <p className="text-muted">After the client record.</p>
                  ) : signedAgreement ? (
                    <Link
                      href={`/admin/agreements/${signedAgreement.id}`}
                      className="text-brand-700 underline"
                    >
                      Signed agreement
                    </Link>
                  ) : openAgreement ? (
                    <Link
                      href={`/admin/agreements/${openAgreement.id}`}
                      className="text-brand-700 underline"
                    >
                      {openAgreement.status === "sent"
                        ? "Waiting for the family to sign"
                        : "Draft: check and send"}
                    </Link>
                  ) : (
                    <Link
                      href={`/admin/agreements/new?client=${client.id}`}
                      className="text-brand-700 underline"
                    >
                      Create the agreement
                    </Link>
                  )}
                </li>
              </ol>
            </Card>
          )}

          {canEdit && a.status === "submitted" && (
            <Card title="Review">
              {missing.length > 0 && (
                <p className="mb-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-950">
                  {missing.length} required question
                  {missing.length === 1 ? " is" : "s are"} not answered.
                </p>
              )}
              <ActionForm
                action={reviewAssessment}
                submitLabel="Confirm"
                inline
              >
                <input type="hidden" name="id" value={a.id} />
                <fieldset className="space-y-2 text-sm">
                  <legend className="sr-only">Decision</legend>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="decision"
                      value="approve"
                      defaultChecked
                      className="h-4 w-4"
                    />{" "}
                    Approve
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="decision"
                      value="return"
                      className="h-4 w-4"
                    />{" "}
                    Send back to the nurse
                  </label>
                </fieldset>
                <label className="mt-3 block text-sm font-medium text-brand-900">
                  Note for the nurse (needed when sending back; replaces the
                  office note)
                  <textarea
                    name="office_notes"
                    rows={3}
                    maxLength={2000}
                    className={adminInput}
                  />
                </label>
              </ActionForm>
            </Card>
          )}

          {canEdit && ["booked", "in_progress"].includes(a.status) && (
            <Card title="Change the visit">
              <ActionForm
                action={rebookAssessment}
                submitLabel="Save changes"
                inline
              >
                <input type="hidden" name="id" value={a.id} />
                <label className="block text-sm font-medium text-brand-900">
                  Assessor
                  <select
                    name="assessor_id"
                    defaultValue={a.assessor_id ?? "link"}
                    className={adminInput}
                  >
                    <option value="link">Send a link (no password)</option>
                    {a.assessor_id &&
                      !(workers ?? []).some((w) => w.id === a.assessor_id) && (
                        <option value={a.assessor_id}>
                          {name(a.assessor) ?? "Current person"} (no longer an
                          assessor)
                        </option>
                      )}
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
                    <input
                      type="date"
                      name="visit_date"
                      required
                      defaultValue={visit.date}
                      className={adminInput}
                    />
                  </label>
                  <label className="text-sm font-medium text-brand-900">
                    Time (Ghana)
                    <input
                      type="time"
                      name="visit_time"
                      required
                      defaultValue={visit.time}
                      className={adminInput}
                    />
                  </label>
                </div>
                <label className="mt-3 block text-sm font-medium text-brand-900">
                  Address
                  <input
                    name="visit_address"
                    maxLength={300}
                    defaultValue={a.visit_address ?? ""}
                    className={adminInput}
                  />
                </label>
              </ActionForm>
            </Card>
          )}

          {canEdit && !["approved", "cancelled"].includes(a.status) && (
            <Card title="Cancel">
              <ActionForm
                action={reviewAssessment}
                submitLabel="Cancel this assessment"
                secondary
                confirm="Cancel this assessment? The nurse will no longer see it."
              >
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
