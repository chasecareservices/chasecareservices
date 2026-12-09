import Link from "next/link";
import { notFound } from "next/navigation";
import { saveAssessmentDraft, submitAssessmentVisit } from "@/app/portal/assessment-actions";
import { AssessmentForm } from "@/components/assessments/AssessmentForm";
import { cleanAnswers, toSections } from "@/lib/assessments";
import { requireWorker } from "@/lib/portal/session";

export const metadata = { title: "Assessment visit" };

export default async function AssessmentVisitPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const [{ id }, { sent }] = await Promise.all([params, searchParams]);
  const worker = await requireWorker();
  const { data: a } = await worker.supabase
    .from("care_assessments")
    .select("id, person_name, template_name, sections, answers, status, visit_at, visit_address, office_notes, updated_at, submitted_at")
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();
  const sections = toSections(a.sections);
  const when = a.visit_at ? new Date(a.visit_at).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Accra" }) : null;

  return (
    <div>
      <Link href="/portal/assessments" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Assessment visits
      </Link>
      <h1 className="mt-2 text-3xl font-bold text-brand-900">{a.person_name}</h1>
      <p className="mt-1 text-muted">
        {a.template_name}
        {when ? ` · ${when}` : ""}
      </p>
      {a.visit_address && (
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.visit_address)}`} className="mt-1 inline-block text-sm font-semibold text-brand-700 underline">
          📍 {a.visit_address}
        </a>
      )}

      {a.status === "submitted" ? (
        <p role="status" className="mt-6 rounded-2xl bg-green-50 p-5 text-green-900 ring-1 ring-green-200">
          {sent ? "Thank you. " : ""}This assessment has been sent to the office. They will be in touch if anything needs changing.
        </p>
      ) : (
        <>
          {a.office_notes && (
            <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
              <strong>From the office: </strong>
              {a.office_notes}
            </p>
          )}
          <div className="mt-5">
            <AssessmentForm
              sections={sections}
              initialAnswers={cleanAnswers(sections, a.answers)}
              mode="nurse"
              assessmentId={a.id}
              updatedAt={a.updated_at}
              saveDraft={saveAssessmentDraft}
              submit={submitAssessmentVisit}
            />
          </div>
        </>
      )}
    </div>
  );
}
