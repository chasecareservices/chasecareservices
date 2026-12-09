import Link from "next/link";
import { createDueBills } from "./actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { BillStateBadge } from "@/components/billing/BillStateBadge";
import { Card, Notice, PageHeader } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { METHODS, balance, billState, daysBetween, formatMoney, formatTotals, shortDate, totalsByCurrency } from "@/lib/billing";
import { todayInGhana } from "@/lib/care";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ made?: string; client?: string }> }) {
  const [{ made }, staff] = await Promise.all([searchParams, requirePermission("payments.view")]);
  const today = todayInGhana();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [{ data: clients }, { data: openBills }, { data: monthPayments }, { data: recent }] = await Promise.all([
    staff.supabase.rpc("billing_clients"),
    staff.supabase.from("care_bills").select("id, number, client_id, description, amount, paid_amount, currency, due_date, status").eq("status", "open").order("due_date").limit(500),
    staff.supabase.from("care_payments").select("amount, currency").is("voided_at", null).gte("paid_on", monthStart).limit(5000),
    staff.supabase
      .from("care_payments")
      .select("id, receipt_number, client_id, amount, currency, method, paid_on, payer_name, voided_at")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);
  const names = new Map((clients ?? []).map((c) => [c.id, c.preferred_name ? `${c.full_name} (${c.preferred_name})` : c.full_name]));
  const bills = openBills ?? [];
  const overdue = bills.filter((b) => billState(b, today) === "overdue");
  const canCreate = staff.can("payments.create");

  return (
    <>
      <PageHeader
        title="Payments"
        intro="Care fees, bills and receipts. Totals are kept separate for each currency."
        actions={
          canCreate ? (
            <ActionForm action={createDueBills} submitLabel="Make the bills due this week" inline secondary>
              <span className="sr-only">Make any bills from the fees that are due in the next 7 days</span>
            </ActionForm>
          ) : undefined
        }
      />
      {made !== undefined && <Notice>{made === "0" ? "All bills due this week were already made." : `${made} new ${made === "1" ? "bill" : "bills"} made.`}</Notice>}

      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Received this month", value: formatTotals(totalsByCurrency(monthPayments ?? [], (p) => p.amount)) },
          { label: "Waiting to be paid", value: formatTotals(totalsByCurrency(bills, balance)) },
          { label: "Overdue", value: formatTotals(totalsByCurrency(overdue, balance)), alert: overdue.length > 0 },
        ].map((s) => (
          <div key={s.label} className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ${s.alert ? "ring-red-300" : "ring-gray-200"}`}>
            <dt className="text-sm text-muted">{s.label}</dt>
            <dd className={`mt-1 text-xl font-bold ${s.alert ? "text-red-800" : "text-brand-900"}`}>{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card title={`Bills to be paid (${bills.length})`}>
            {!bills.length ? (
              <p className="text-sm text-muted">Nothing is waiting to be paid.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs uppercase text-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-3">Client</th>
                      <th scope="col" className="py-2 pr-3">Bill</th>
                      <th scope="col" className="py-2 pr-3">Due</th>
                      <th scope="col" className="py-2 pr-3 text-right">Left to pay</th>
                      <th scope="col" className="py-2"><span className="sr-only">Status</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {bills.map((b) => {
                      const state = billState(b, today);
                      return (
                        <tr key={b.id}>
                          <td className="py-2 pr-3">
                            <Link href={`/admin/payments/client/${b.client_id}#bills`} className="font-semibold text-brand-700 underline">
                              {names.get(b.client_id) ?? "Client"}
                            </Link>
                          </td>
                          <td className="py-2 pr-3">
                            <span className="block">{b.description}</span>
                            <span className="block text-xs text-muted">{b.number}</span>
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap">
                            {shortDate(b.due_date)}
                            {state === "overdue" && <span className="block text-xs text-red-800">{daysBetween(b.due_date, today)} days late</span>}
                          </td>
                          <td className="py-2 pr-3 text-right font-semibold whitespace-nowrap">{formatMoney(balance(b), b.currency)}</td>
                          <td className="py-2">
                            <BillStateBadge state={state} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Latest payments">
            {!recent?.length ? (
              <p className="text-sm text-muted">No payments recorded yet.</p>
            ) : (
              <ul className="divide-y divide-gray-100 text-sm">
                {recent.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <Link href={`/admin/payments/client/${p.client_id}#payments`} className="font-semibold text-brand-700 underline">
                        {names.get(p.client_id) ?? "Client"}
                      </Link>
                      <span className="block text-xs text-muted">
                        {shortDate(p.paid_on)} · {METHODS[p.method as keyof typeof METHODS] ?? p.method} · from {p.payer_name} ·{" "}
                        <a href={`/admin/receipts/${p.receipt_number}`} className="underline" target="_blank" rel="noopener">
                          {p.receipt_number}
                        </a>
                      </span>
                    </span>
                    <span className={`font-semibold ${p.voided_at ? "text-muted line-through" : ""}`}>
                      {formatMoney(p.amount, p.currency)}
                      {p.voided_at && <span className="sr-only"> (void)</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card title="Open a client's account">
          <p className="mb-3 text-sm text-muted">Set fees, make a bill, record a payment or send a receipt.</p>
          <form action="/admin/payments/client" method="get">
            <label className="block text-sm font-medium text-brand-900">
              Client
              <select name="id" required className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                <option value="">Choose…</option>
                {(clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {names.get(c.id)}
                    {c.is_active ? "" : " (care ended)"}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="mt-3 inline-flex min-h-10 items-center rounded-full bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-700">
              Open
            </button>
          </form>
        </Card>
      </div>
    </>
  );
}
