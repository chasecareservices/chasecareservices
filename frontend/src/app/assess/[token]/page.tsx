import { createClient } from "@supabase/supabase-js";
import { saveLinkDraft, submitLinkVisit } from "../actions";
import { AssessmentForm } from "@/components/assessments/AssessmentForm";
import type { Database } from "@/lib/database.types";
import { LINK_TOKEN } from "@/lib/assessment-link";
import { cleanAnswers, toSections } from "@/lib/assessments";

export const metadata = { title: "Assessment visit" };
export const dynamic = "force-dynamic";

async function visitFor(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !LINK_TOKEN.test(token)) return null;
  const db = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await db.rpc("assessment_by_link", { token });
  return data?.[0] ?? null;
}

/** The assessment form, opened from the link the office sent. No password. */
export default async function AssessByLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const a = await visitFor(token);
  if (!a) {
    return (
      <div role="alert" className="rounded-2xl bg-white p-6 ring-1 ring-gray-200">
        <h1 className="text-2xl font-bold text-brand-900">This link doesn&apos;t work any more</h1>
        <p className="mt-2 text-ink">The form may already have been sent, the link may have expired, or the office may have turned it off. Please call the office for a new link.</p>
      </div>
    );
  }
  const sections = toSections(a.sections);
  const when = a.visit_at ? new Date(a.visit_at).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Accra" }) : null;
  return (
    <div>
      <h1 className="text-3xl font-bold text-brand-900">{a.person_name}</h1>
      <p className="mt-1 text-muted">
        {a.template_name}
        {when ? ` · ${when}` : ""}
      </p>
      {a.visit_address && (
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.visit_address)}`} rel="noreferrer" className="mt-1 inline-block text-sm font-semibold text-brand-700 underline">
          📍 {a.visit_address}
        </a>
      )}
      {a.office_notes && (
        <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
          <strong>From the office: </strong>
          {a.office_notes}
        </p>
      )}
      <p className="mt-4 rounded-2xl bg-white p-4 text-sm text-ink ring-1 ring-brand-100">
        Fill this in with the family. Your answers save as you go. At the end, enter your name, sign and send it to the office. Please don&apos;t share this link.
      </p>
      <div className="mt-5">
        <AssessmentForm
          sections={sections}
          initialAnswers={cleanAnswers(sections, a.answers)}
          mode="nurse"
          askName
          assessmentId={token}
          updatedAt={a.updated_at}
          saveDraft={saveLinkDraft}
          submit={submitLinkVisit}
        />
      </div>
    </div>
  );
}
