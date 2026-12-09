import Link from "next/link";
import { BillStateBadge } from "@/components/billing/BillStateBadge";
import { METHODS, balance, billState, formatMoney, formatTotals, shortDate, totalsByCurrency } from "@/lib/billing";
import { todayInGhana } from "@/lib/care";
import { getSiteSettings } from "@/lib/content";
import { requireFamily } from "@/lib/family/session";

export const metadata = { title: "Payments" };

export default async function FamilyPayments() {
  const family = await requireFamily();
  const [{ data: bills }, { data: payments }, settings] = await Promise.all([
    family.supabase
      .from("care_bills")
      .select("id, number, description, amount, paid_amount, currency, due_date, status, client:care_clients(full_name, preferred_name)")
      .order("due_date", { ascending: false })
      .limit(100),
    family.supabase.from("care_payments").select("id, receipt_number, amount, currency, method, paid_on, voided_at").order("paid_on", { ascending: false }).limit(100),
    getSiteSettings(),
  ]);
  const today = todayInGhana();
  const open = (bills ?? []).filter((b) => b.status === "open");
  const overdue = open.filter((b) => billState(b, today) === "overdue");
  const who = (b: { client: unknown }) => {
    const c = b.client as { full_name: string; preferred_name: string | null } | null;
    return c?.preferred_name || c?.full_name || "";
  };

  return (
    <div className="space-y-8">
      <section>
        <p>
          <Link href="/family" className="text-sm font-semibold text-brand-700 underline">
            ← Home
          </Link>
        </p>
        <h1 className="mt-2 text-3xl font-bold text-brand-900">Payments</h1>
        {!bills?.length && !payments?.length ? (
          <p className="mt-3 rounded-2xl bg-white p-5 text-muted ring-1 ring-brand-100">
            There are no bills for you. Bills and receipts are shown to the family member who pays for care. If that is you, please call the office.
          </p>
        ) : (
          <div className={`mt-4 rounded-2xl p-5 ring-1 ${overdue.length ? "bg-red-50 ring-red-200" : "bg-white ring-brand-100"}`}>
            <p className="text-sm text-muted">To pay now</p>
            <p className="text-2xl font-bold text-brand-900">{formatTotals(totalsByCurrency(open, balance), "Nothing. Thank you!")}</p>
            {overdue.length > 0 && <p className="mt-1 font-semibold text-red-800">Overdue: {formatTotals(totalsByCurrency(overdue, balance))}</p>}
            {open.length > 0 && (
              <p className="mt-3 text-sm">
                To pay, use the details in your service agreement or call the office{settings.phone ? ` on ${settings.phone}` : ""}. Your receipt appears here once the office records the payment.
              </p>
            )}
          </div>
        )}
      </section>

      {!!bills?.length && (
        <section aria-labelledby="bills-h">
          <h2 id="bills-h" className="text-xl font-bold text-brand-900">
            Bills
          </h2>
          <ul className="mt-3 divide-y divide-brand-100 overflow-hidden rounded-2xl bg-white ring-1 ring-brand-100">
            {bills.map((b) => {
              const state = billState(b, today);
              return (
                <li key={b.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
                  <span>
                    <span className="block font-semibold text-brand-900">{b.description}</span>
                    <span className="block text-sm text-muted">
                      {who(b)} · due {shortDate(b.due_date)} · {b.number}
                    </span>
                  </span>
                  <span className="ml-auto flex flex-col items-end gap-1 text-right">
                    <span className="block font-semibold">{formatMoney(state === "paid" ? b.amount : balance(b), b.currency)}</span>
                    {state !== "paid" && Number(b.paid_amount) > 0 && <span className="block text-xs text-muted">of {formatMoney(b.amount, b.currency)}</span>}
                    <BillStateBadge state={state} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!!payments?.length && (
        <section aria-labelledby="receipts-h">
          <h2 id="receipts-h" className="text-xl font-bold text-brand-900">
            Receipts
          </h2>
          <ul className="mt-3 divide-y divide-brand-100 overflow-hidden rounded-2xl bg-white ring-1 ring-brand-100">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span>
                  <a href={`/family/receipts/${p.receipt_number}`} className="font-semibold text-brand-700 underline">
                    Receipt {p.receipt_number}
                    <span className="sr-only"> (PDF)</span>
                  </a>
                  <span className="block text-sm text-muted">
                    {shortDate(p.paid_on)} · {METHODS[p.method as keyof typeof METHODS] ?? p.method}
                    {p.voided_at ? " · cancelled by the office" : ""}
                  </span>
                </span>
                <span className={`font-semibold ${p.voided_at ? "text-muted line-through" : ""}`}>{formatMoney(p.amount, p.currency)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
