import { BILL_STATE_LABEL } from "@/lib/billing";

const STYLES = {
  open: "bg-brand-50 text-brand-800 ring-brand-200",
  overdue: "bg-red-50 text-red-800 ring-red-200",
  paid: "bg-green-50 text-green-800 ring-green-200",
  void: "bg-gray-100 text-gray-700 ring-gray-200",
} as const;

export function BillStateBadge({ state }: { state: keyof typeof STYLES }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STYLES[state]}`}>{BILL_STATE_LABEL[state]}</span>;
}
