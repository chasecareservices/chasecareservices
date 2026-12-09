import Link from "next/link";
import { ASSESSMENT_STATUS, type AssessmentStatus } from "@/lib/assessments";
import { requireWorker } from "@/lib/portal/session";

export const metadata = { title: "Assessment visits" };

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Accra" }) : "Time to be confirmed";

export default async function MyAssessmentsPage() {
  const worker = await requireWorker();
  const { data: list } = await worker.supabase.rpc("my_assessments");
  return (
    <div>
      <h1 className="text-3xl font-bold text-brand-900">Assessment visits</h1>
      <p className="mt-2 text-muted">Home visits the office has booked for you. Open one to fill in the form with the family.</p>
      {!list?.length ? (
        <p className="mt-6 rounded-2xl bg-white p-6 text-muted ring-1 ring-brand-100">No assessment visits booked for you.</p>
      ) : (
        <ul className="mt-6 divide-y divide-brand-100 overflow-hidden rounded-2xl bg-white ring-1 ring-brand-100">
          {list.map((a) => (
            <li key={a.id}>
              <Link href={`/portal/assessments/${a.id}`} className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-brand-50">
                <span>
                  <span className="block font-semibold text-brand-900">{a.person_name}</span>
                  <span className="block text-sm text-muted">
                    {fmt(a.visit_at)} · {a.template_name}
                  </span>
                  {a.visit_address && <span className="block text-sm text-muted">{a.visit_address}</span>}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${a.status === "submitted" ? "bg-green-100 text-green-800" : "bg-accent-100 text-accent-700"}`}>
                  {a.status === "submitted" ? "Sent to office" : ASSESSMENT_STATUS[a.status as AssessmentStatus] ?? a.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
