import { ASSESSMENT_STATUS, type AssessmentStatus } from "@/lib/assessments";

const TONE: Record<string, string> = {
  booked: "bg-accent-100 text-accent-700",
  in_progress: "bg-brand-100 text-brand-800",
  submitted: "bg-amber-100 text-amber-900",
  approved: "bg-green-100 text-green-800",
  cancelled: "bg-gray-200 text-gray-700",
};

export function AssessmentStatusBadge({ status }: { status: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[status] ?? "bg-gray-100"}`}>{ASSESSMENT_STATUS[status as AssessmentStatus] ?? status}</span>;
}
