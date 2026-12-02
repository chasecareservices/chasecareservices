import Link from "next/link";
import { notFound } from "next/navigation";
import { confirmCarePlanRead } from "@/app/portal/care-plan-actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { PdfViewer } from "@/components/documents/PdfViewer";
import { formatVisitDate } from "@/components/portal/ReportBits";
import { mapsLink } from "@/lib/care";
import { carePlanChangedAt, readState } from "@/lib/care-plan-reads";
import { docxToHtml } from "@/lib/drive/convert";
import { downloadFile } from "@/lib/drive/google";
import { previewKind } from "@/lib/drive/preview";
import { requireWorker } from "@/lib/portal/session";

export const metadata = { title: "Care plan" };

const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso));

/** A care plan document, shown on the page (caregivers view on screen only, no downloads). */
async function DocumentView({ doc }: { doc: { id: string; name: string; mime_type: string; drive_file_id: string } }) {
  const kind = previewKind(doc.mime_type, doc.name);
  const src = `/api/documents/${doc.id}`;
  if (kind === "pdf") return <PdfViewer src={src} title={doc.name} />;
  // eslint-disable-next-line @next/next/no-img-element -- a private file streamed through the app
  if (kind === "image") return <img src={src} alt={doc.name} className="w-full rounded-xl border border-gray-200" />;
  if (kind === "word" || kind === "text") {
    try {
      const buf = await (await downloadFile(doc.drive_file_id)).arrayBuffer();
      if (kind === "text") return <pre className="whitespace-pre-wrap rounded-xl bg-white p-4 font-sans text-base ring-1 ring-gray-200">{new TextDecoder().decode(buf)}</pre>;
      const { html } = await docxToHtml(buf);
      return <div className="doc-preview rounded-xl bg-white p-4 text-base ring-1 ring-gray-200 sm:p-6" dangerouslySetInnerHTML={{ __html: html || "<p><em>This document is empty.</em></p>" }} />;
    } catch {
      return <p className="text-sm text-red-800">This document couldn&apos;t be loaded. Try again, or ask the office.</p>;
    }
  }
  return <p className="text-sm text-muted">This kind of file can&apos;t be shown in the app. Ask the office for the details.</p>;
}

export default async function CarePlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ read?: string }> }) {
  const { id } = await params;
  const { read } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const worker = await requireWorker();
  // The database only returns clients this caregiver is assigned to.
  const [{ data: c }, { data: plan }, { data: docs }, { data: myRead }] = await Promise.all([
    worker.supabase
      .from("care_clients")
      .select("id, full_name, preferred_name, area, care_summary, address, digital_address, home_lat, home_lng, guardian_name, guardian_phone, guardian_relationship, emergency_contact_name, emergency_contact_phone")
      .eq("id", id)
      .maybeSingle(),
    worker.supabase.from("care_plans").select("about_me, goals, visit_tasks, risks, medication_notes, review_date, updated_at").eq("client_id", id).maybeSingle(),
    worker.supabase.from("care_documents").select("id, name, mime_type, drive_file_id, created_at, updated_at").eq("client_id", id).eq("category", "care_plan").order("created_at", { ascending: false }),
    worker.supabase.from("care_plan_reads").select("read_at").eq("client_id", id).eq("worker_id", worker.user.id).maybeSingle(),
  ]);
  if (!c) notFound();
  const name = c.preferred_name || c.full_name;
  const changedAt = carePlanChangedAt(plan?.updated_at, docs ?? []);
  const state = readState(changedAt, myRead?.read_at);

  return (
    <div className="space-y-6">
      <p>
        <Link href="/portal" className="font-semibold text-brand-700 underline">
          ← Today
        </Link>
      </p>
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-accent-600">Care plan</p>
        <h1 className="text-3xl font-bold text-brand-900">{name}</h1>
        {c.preferred_name && <p className="text-muted">{c.full_name}</p>}
      </div>

      {read && <p role="status" className="rounded-2xl bg-green-50 p-4 font-semibold text-green-900 ring-1 ring-green-300">✓ Thank you. The office can see you&apos;ve read this care plan.</p>}
      {!read && (state === "unread" || state === "updated") && (
        <p className="rounded-2xl bg-accent-50 p-4 font-semibold text-ink ring-1 ring-accent-300">
          {state === "updated" ? "This care plan has changed since you last read it." : "Please read this care plan before your next visit."} Confirm at the bottom when you&apos;ve gone through it.
        </p>
      )}

      <section aria-labelledby="where-h" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-brand-100">
        <h2 id="where-h" className="text-lg font-bold text-brand-900">Patient details</h2>
        <dl className="mt-3 space-y-3">
          {(c.address || c.digital_address || c.area || c.home_lat != null) && (
            <div>
              <dt className="font-semibold text-brand-900">Where you work</dt>
              <dd>
                {c.address && <span className="block">{c.address}</span>}
                {c.area && <span className="block text-muted">{c.area}</span>}
                {c.digital_address && <span className="block">Digital address: {c.digital_address}</span>}
                {c.home_lat != null && c.home_lng != null && (
                  <a href={mapsLink(c.home_lat, c.home_lng)} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">
                    Open the home in Google Maps
                  </a>
                )}
              </dd>
            </div>
          )}
          {c.guardian_name && (
            <div>
              <dt className="font-semibold text-brand-900">Guardian</dt>
              <dd>
                {c.guardian_name}
                {c.guardian_relationship && <span className="text-muted"> · the patient is their {c.guardian_relationship.toLowerCase()}</span>}
                {c.guardian_phone && (
                  <a href={`tel:${c.guardian_phone.replace(/\s/g, "")}`} className="block font-semibold text-brand-700 underline">
                    Call {c.guardian_phone}
                  </a>
                )}
              </dd>
            </div>
          )}
          {c.emergency_contact_name && (
            <div>
              <dt className="font-semibold text-brand-900">Emergency contact</dt>
              <dd>
                {c.emergency_contact_name}
                {c.emergency_contact_phone && (
                  <a href={`tel:${c.emergency_contact_phone.replace(/\s/g, "")}`} className="block font-semibold text-brand-700 underline">
                    Call {c.emergency_contact_phone}
                  </a>
                )}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section aria-labelledby="plan-h" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-brand-100">
        <h2 id="plan-h" className="text-lg font-bold text-brand-900">The care plan</h2>
        {!plan && !c.care_summary ? (
          <p className="mt-2 text-muted">The office hasn&apos;t written the care plan yet.</p>
        ) : (
          <div className="mt-3 space-y-5 text-base">
            {plan?.about_me && (
              <div>
                <h3 className="font-semibold text-brand-900">About {name}</h3>
                <p className="mt-1 whitespace-pre-line">{plan.about_me}</p>
              </div>
            )}
            {plan?.goals?.length ? (
              <div>
                <h3 className="font-semibold text-brand-900">What we are working towards</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {plan.goals.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {plan?.visit_tasks?.length ? (
              <div>
                <h3 className="font-semibold text-brand-900">What to do on each visit</h3>
                <ol className="mt-1 list-decimal space-y-1 pl-5">
                  {plan.visit_tasks.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ol>
              </div>
            ) : null}
            {plan?.risks && (
              <div className="rounded-xl bg-amber-50 p-4 text-amber-950 ring-1 ring-amber-200">
                <h3 className="font-semibold">Take care: risks and how to manage them</h3>
                <p className="mt-1 whitespace-pre-line">{plan.risks}</p>
              </div>
            )}
            {plan?.medication_notes && (
              <div>
                <h3 className="font-semibold text-brand-900">Medication</h3>
                <p className="mt-1 whitespace-pre-line">{plan.medication_notes}</p>
              </div>
            )}
            {c.care_summary && (
              <div>
                <h3 className="font-semibold text-brand-900">Notes from the office</h3>
                <p className="mt-1 whitespace-pre-line">{c.care_summary}</p>
              </div>
            )}
            {plan?.review_date && <p className="text-sm text-muted">Next review: {formatVisitDate(plan.review_date)}</p>}
          </div>
        )}
      </section>

      {docs && docs.length > 0 && (
        <section aria-labelledby="docs-h" className="space-y-4">
          <h2 id="docs-h" className="text-lg font-bold text-brand-900">Care plan documents</h2>
          {docs.map((d) => (
            <div key={d.id} className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100">
              <h3 className="mb-3 font-semibold text-brand-900">{d.name}</h3>
              <DocumentView doc={d} />
            </div>
          ))}
          <p className="text-sm text-muted">These documents are for reading in the app only. Please don&apos;t take screenshots or share them.</p>
        </section>
      )}

      {state !== "none" && (
        <section aria-labelledby="confirm-h" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-brand-100">
          <h2 id="confirm-h" className="text-lg font-bold text-brand-900">Have you read it?</h2>
          {state === "read" && myRead ? (
            <p className="mt-2 font-semibold text-green-800">✓ You confirmed you read this care plan on {when(myRead.read_at)}.</p>
          ) : (
            <>
              <p className="mt-1 mb-3 text-sm text-muted">Ask the office if anything is unclear before your visit.</p>
              <ActionForm action={confirmCarePlanRead} submitLabel="I've read and understood this care plan">
                <input type="hidden" name="client_id" value={c.id} />
              </ActionForm>
            </>
          )}
        </section>
      )}
    </div>
  );
}
