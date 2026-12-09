import { AGREEMENT_STATUS, type AgreementStatus } from "@/lib/agreements";

const TONE: Record<string, string> = {
  draft: "bg-gray-100 text-gray-800",
  sent: "bg-amber-100 text-amber-900",
  signed: "bg-green-100 text-green-800",
  void: "bg-gray-200 text-gray-600 line-through",
};

export function AgreementStatusBadge({ status }: { status: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[status] ?? "bg-gray-100"}`}>{AGREEMENT_STATUS[status as AgreementStatus] ?? status}</span>;
}
