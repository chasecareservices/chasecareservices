import Link from "next/link";
import { notFound } from "next/navigation";
import { createBill, recordPayment, resendReceipt, saveFee, setReminders, stopFee, voidBill, voidPayment } from "../../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { BillStateBadge } from "@/components/billing/BillStateBadge";
import { Card, Notice, PageHeader, adminInput, formatDateTime } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { CURRENCIES, FREQUENCIES, MAX_REMINDERS, METHODS, balance, billState, formatMoney, formatTotals, shortDate, totalsByCurrency } from "@/lib/billing";
import { todayInGhana } from "@/lib/care";
import { getSiteSettings } from "@/lib/content";

export const metadata = { title: "Client payments" };

const SAVED: Record<string, string> = {
  "fee-new": "Fee added. Any bills already due have been made.",
  fee: "Fee saved.",
  "fee-stopped": "Fee stopped. No new bills will be made from it.",
  "fee-restarted": "Fee restarted.",
  bill: "Bill made.",
  "bill-void": "The bill is now void.",
  paid: "Payment recorded.",
  "payment-void": "The payment is now void. Its receipt is marked VOID.",
  resent: "The receipt has been sent again.",
  "reminders-paused": "Payment reminders are paused for this client.",
  "reminders-on": "Payment reminders are on again. The next one goes with the next daily run.",
};

type Payer = { user_id: string; full_name: string; email: string; relationship: string | null };

function PayerSelect({ payers, value, label = "Family member who pays" }: { payers: Payer[]; value?: string | null; label?: string }) {
  return (
    <label className="block text-sm font-medium text-brand-900">
      {label}
      <select name="payer_user_id" defaultValue={value ?? payers[0]?.user_id ?? ""} className={adminInput}>
        <option value="">Nobody in the portal (paid in person)</option>
        {payers.map((p) => (
          <option key={p.user_id} value={p.user_id}>
            {p.full_name}
            {p.relationship ? ` (${p.relationship.toLowerCase()})` : ""}
          </option>
        ))}
      </select>
      <span className="mt-1 block text-xs font-normal text-muted">They see the bills and receipts in the family portal and get receipts by email.</span>
    </label>
  );
}

export default async function ClientPayments({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; bill?: string; receipt?: string }> }) {
  const [{ id }, { saved, bill: chosenBill, receipt }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requirePermission("payments.view");
  const [{ data: clients }, { data: payersRaw }, { data: fees }, { data: bills }, { data: payments }, settings] = await Promise.all([
    staff.supabase.rpc("billing_clients"),
    staff.supabase.rpc("billing_payers", { client: id }),
    staff.supabase.from("care_fees").select("*").eq("client_id", id).order("is_active", { ascending: false }).order("created_at"),
    staff.supabase.from("care_bills").select("*").eq("client_id", id).order("due_date", { ascending: false }).limit(200),
    staff.supabase.from("care_payments").select("*").eq("client_id", id).order("paid_on", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    getSiteSettings(),
  ]);
  const client = (clients ?? []).find((c) => c.id === id);
  if (!client) notFound();
  const payers = (payersRaw ?? []) as Payer[];
  const payerName = (uid: string | null) => payers.find((p) => p.user_id === uid)?.full_name;
  const today = todayInGhana();
  const open = (bills ?? []).filter((b) => b.status === "open");
  const overdue = open.filter((b) => billState(b, today) === "overdue");
  const forPayment = open.find((b) => b.id === chosenBill) ?? overdue.at(-1) ?? open.at(-1);
  const defaultCurrency = (fees ?? [])[0]?.currency ?? (CURRENCIES as readonly string[]).find((c) => c === settings.currency) ?? "GHS";
  const canCreate = staff.can("payments.create");
  const canEdit = staff.can("payments.edit");

  return (
    <>
      <p className="mb-4">
        <Link href="/admin/payments" className="text-sm font-medium text-brand-700 underline">
          ← Payments
        </Link>
        {staff.can("clients.view") && (
          <Link href={`/admin/care-clients/${id}`} className="ml-4 text-sm font-medium text-brand-700 underline">
            Client record
          </Link>
        )}
      </p>
      {saved && SAVED[saved] && (
        <Notice>
          {SAVED[saved]}
          {saved === "paid" && receipt && (
            <>
              {" "}
              Receipt{" "}
              <a href={`/admin/receipts/${receipt}`} target="_blank" rel="noopener" className="font-semibold underline">
                {receipt}
              </a>
              .
            </>
          )}
        </Notice>
      )}
      <PageHeader
        title={`Payments: ${client.full_name}`}
        intro={
          <>
            Waiting to be paid: <strong>{formatTotals(totalsByCurrency(open, balance))}</strong>
            {overdue.length > 0 && (
              <>
                {" "}
                · <span className="font-semibold text-red-800">Overdue: {formatTotals(totalsByCurrency(overdue, balance))}</span>
              </>
            )}
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          <section id="bills" className="scroll-mt-24">
            <Card title="Bills">
              {!bills?.length ? (
                <p className="text-sm text-muted">No bills yet. Add a fee below and the bills are made on their due dates, or make a one-off bill.</p>
              ) : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {bills.map((b) => {
                    const state = billState(b, today);
                    return (
                      <li key={b.id} className="py-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <span>
                            <span className="block font-semibold text-brand-900">{b.description}</span>
                            <span className="block text-xs text-muted">
                              {b.number} · due {shortDate(b.due_date)}
                              {b.payer_user_id && payerName(b.payer_user_id) ? ` · ${payerName(b.payer_user_id)} pays` : ""}
                            </span>
                            {b.status === "void" && <span className="block text-xs text-muted">Void: {b.void_reason}</span>}
                            {b.status === "open" && b.reminders_sent > 0 && (
                              <span className="block text-xs text-muted">
                                Reminders sent: {b.reminders_sent} of {MAX_REMINDERS}
                                {b.last_reminder_at ? `, last on ${shortDate(b.last_reminder_at)}` : ""}
                              </span>
                            )}
                          </span>
                          <span className="text-right">
                            <span className={`block font-semibold ${b.status === "void" ? "line-through text-muted" : ""}`}>{formatMoney(b.amount, b.currency)}</span>
                            {b.status === "open" && Number(b.paid_amount) > 0 && <span className="block text-xs text-muted">{formatMoney(balance(b), b.currency)} left</span>}
                            <BillStateBadge state={state} />
                          </span>
                        </div>
                        {b.status === "open" && (
                          <div className="mt-2 flex flex-wrap items-center gap-4">
                            {canCreate && (
                              <Link href={`/admin/payments/client/${id}?bill=${b.id}#record`} className="font-semibold text-brand-700 underline">
                                Record a payment
                              </Link>
                            )}
                            {canEdit && Number(b.paid_amount) === 0 && (
                              <details>
                                <summary className="cursor-pointer text-muted underline">Make void</summary>
                                <ActionForm action={voidBill} submitLabel="Make this bill void" secondary confirm="Make this bill void? This can't be undone.">
                                  <input type="hidden" name="id" value={b.id} />
                                  <input type="hidden" name="client_id" value={id} />
                                  <label className="mt-2 block text-sm font-medium text-brand-900">
                                    Reason
                                    <input name="void_reason" required minLength={3} maxLength={500} className={adminInput} />
                                  </label>
                                </ActionForm>
                              </details>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </section>

          <section id="payments" className="scroll-mt-24">
            <Card title="Payments and receipts">
              {!payments?.length ? (
                <p className="text-sm text-muted">No payments recorded yet.</p>
              ) : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {payments.map((p) => (
                    <li key={p.id} className="py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span>
                          <a href={`/admin/receipts/${p.receipt_number}`} target="_blank" rel="noopener" className="font-semibold text-brand-700 underline">
                            Receipt {p.receipt_number}
                          </a>
                          <span className="block text-xs text-muted">
                            {shortDate(p.paid_on)} · {METHODS[p.method as keyof typeof METHODS] ?? p.method}
                            {p.reference ? ` · ref ${p.reference}` : ""} · from {p.payer_name}
                          </span>
                          {p.emailed_at && <span className="block text-xs text-muted">Receipt emailed {formatDateTime(p.emailed_at)}</span>}
                          {p.voided_at && <span className="block text-xs font-semibold text-red-800">Void: {p.void_reason}</span>}
                        </span>
                        <span className={`font-semibold ${p.voided_at ? "line-through text-muted" : ""}`}>{formatMoney(p.amount, p.currency)}</span>
                      </div>
                      {!p.voided_at && (
                        <div className="mt-2 flex flex-wrap items-start gap-4">
                          {p.payer_user_id && (
                            <ActionForm action={resendReceipt} submitLabel="Email the receipt again" inline secondary>
                              <input type="hidden" name="id" value={p.id} />
                              <input type="hidden" name="client_id" value={id} />
                            </ActionForm>
                          )}
                          {canEdit && (
                            <details>
                              <summary className="cursor-pointer py-2 text-muted underline">Make void</summary>
                              <ActionForm action={voidPayment} submitLabel="Make this payment void" secondary confirm="Make this payment void? The receipt will be marked VOID. This can't be undone.">
                                <input type="hidden" name="id" value={p.id} />
                                <input type="hidden" name="client_id" value={id} />
                                <label className="mt-2 block text-sm font-medium text-brand-900">
                                  Reason
                                  <input name="void_reason" required minLength={3} maxLength={500} placeholder="e.g. Recorded twice" className={adminInput} />
                                </label>
                              </ActionForm>
                            </details>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>

          <section id="fees" className="scroll-mt-24">
            <Card title="Fees">
              {!fees?.length && <p className="mb-4 text-sm text-muted">No fees set yet.</p>}
              <ul className="divide-y divide-gray-100 text-sm">
                {(fees ?? []).map((f) => (
                  <li key={f.id} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span>
                        <span className={`block font-semibold ${f.is_active ? "text-brand-900" : "text-muted"}`}>
                          {f.description}
                          {!f.is_active && " (stopped)"}
                        </span>
                        <span className="block text-xs text-muted">
                          {FREQUENCIES[f.frequency as keyof typeof FREQUENCIES]}
                          {f.frequency === "monthly" ? `, due on day ${f.due_day}` : f.frequency === "weekly" ? `, from ${shortDate(f.start_date)}` : `, due ${shortDate(f.start_date)}`}
                          {f.end_date ? ` until ${shortDate(f.end_date)}` : ""}
                          {payerName(f.payer_user_id) ? ` · ${payerName(f.payer_user_id)} pays` : ""}
                        </span>
                      </span>
                      <span className="font-semibold">{formatMoney(f.amount, f.currency)}</span>
                    </div>
                    {canEdit && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-brand-700 underline">Change</summary>
                        <FeeForm clientId={id} payers={payers} fee={f} defaultCurrency={f.currency} today={today} />
                        <div className="mt-3">
                          <ActionForm action={stopFee} submitLabel={f.is_active ? "Stop this fee" : "Restart this fee"} inline secondary confirm={f.is_active ? "Stop this fee? Bills already made stay as they are." : undefined}>
                            <input type="hidden" name="id" value={f.id} />
                            <input type="hidden" name="client_id" value={id} />
                            {!f.is_active && <input type="hidden" name="restart" value="1" />}
                          </ActionForm>
                        </div>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
              {canCreate && (
                <details className="mt-4" open={!fees?.length}>
                  <summary className="cursor-pointer font-semibold text-brand-700 underline">Add a fee</summary>
                  <FeeForm clientId={id} payers={payers} defaultCurrency={defaultCurrency} today={today} />
                </details>
              )}
            </Card>
          </section>
        </div>

        <div className="space-y-6">
          <section id="reminders" className="scroll-mt-24">
            <Card title="Overdue reminders">
              {client.billing_reminders_paused ? (
                <p className="text-sm">
                  <strong className="text-amber-900">Paused.</strong> No reminders are sent for {client.preferred_name || client.full_name}&apos;s bills.
                  {client.billing_reminders_note ? ` Note: ${client.billing_reminders_note}` : ""}
                </p>
              ) : (
                <p className="text-sm text-muted">
                  On. The family member who pays gets an email and a phone notification the day after a bill is due, then every 7 days, {MAX_REMINDERS} at most. They don&apos;t mention any care or health details.
                </p>
              )}
              {canEdit && (
                <div className="mt-3">
                  <ActionForm action={setReminders} submitLabel={client.billing_reminders_paused ? "Turn reminders back on" : "Pause reminders"} inline secondary>
                    <input type="hidden" name="client_id" value={id} />
                    {!client.billing_reminders_paused && (
                      <>
                        <input type="hidden" name="paused" value="1" />
                        <label className="block text-sm font-medium text-brand-900">
                          Why <span className="font-normal text-muted">(optional, for the office)</span>
                          <input name="note" maxLength={300} placeholder="e.g. Paying in two parts, agreed by phone" className={adminInput} />
                        </label>
                      </>
                    )}
                  </ActionForm>
                </div>
              )}
            </Card>
          </section>

          {canCreate && (
            <section id="record" className="scroll-mt-24">
              <Card title="Record a payment">
                <ActionForm action={recordPayment} submitLabel="Record payment and make receipt">
                  <input type="hidden" name="client_id" value={id} />
                  <div className="space-y-4">
                    <label className="block text-sm font-medium text-brand-900">
                      For bill
                      <select name="bill_id" defaultValue={forPayment?.id ?? ""} className={adminInput}>
                        {open.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.number}: {b.description} ({formatMoney(balance(b), b.currency)} left)
                          </option>
                        ))}
                        <option value="">No bill (e.g. a payment in advance)</option>
                      </select>
                    </label>
                    <div className="grid grid-cols-[1fr_auto] gap-3">
                      <label className="block text-sm font-medium text-brand-900">
                        Amount received
                        <input name="amount" inputMode="decimal" required defaultValue={forPayment ? balance(forPayment).toFixed(2) : ""} className={adminInput} />
                      </label>
                      <label className="block text-sm font-medium text-brand-900">
                        Currency
                        <select name="currency" defaultValue={forPayment?.currency ?? defaultCurrency} className={adminInput}>
                          {CURRENCIES.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <p className="-mt-2 text-xs text-muted">With a bill, the bill&apos;s currency is always used.</p>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-sm font-medium text-brand-900">
                        Paid by
                        <select name="pay_method" defaultValue="mobile_money" className={adminInput}>
                          {Object.entries(METHODS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-sm font-medium text-brand-900">
                        Date paid
                        <input type="date" name="paid_on" required defaultValue={today} max={today} className={adminInput} />
                      </label>
                    </div>
                    <label className="block text-sm font-medium text-brand-900">
                      Reference <span className="font-normal text-muted">(optional)</span>
                      <input name="reference" maxLength={120} placeholder="e.g. mobile money transaction ID" className={adminInput} />
                    </label>
                    <label className="block text-sm font-medium text-brand-900">
                      Name on the receipt
                      <input name="payer_name" required minLength={2} maxLength={120} defaultValue={payerName(forPayment?.payer_user_id ?? null) ?? payers[0]?.full_name ?? ""} className={adminInput} />
                    </label>
                    <PayerSelect payers={payers} value={forPayment?.payer_user_id} label="Send the receipt to" />
                    <label className="block text-sm font-medium text-brand-900">
                      Office note <span className="font-normal text-muted">(not on the receipt)</span>
                      <textarea name="notes" rows={2} maxLength={1000} className={adminInput} />
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="send_receipt" defaultChecked className="h-4 w-4" />
                      Email the receipt and send a phone notification
                    </label>
                  </div>
                </ActionForm>
              </Card>
            </section>
          )}

          {canCreate && (
            <Card title="Make a one-off bill">
              <ActionForm action={createBill} submitLabel="Make bill">
                <input type="hidden" name="client_id" value={id} />
                <div className="space-y-4">
                  <label className="block text-sm font-medium text-brand-900">
                    What it is for
                    <input name="description" required minLength={2} maxLength={300} placeholder="e.g. Extra overnight care, 12 December" className={adminInput} />
                  </label>
                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <label className="block text-sm font-medium text-brand-900">
                      Amount
                      <input name="amount" inputMode="decimal" required className={adminInput} />
                    </label>
                    <label className="block text-sm font-medium text-brand-900">
                      Currency
                      <select name="currency" defaultValue={defaultCurrency} className={adminInput}>
                        {CURRENCIES.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="block text-sm font-medium text-brand-900">
                    Due date
                    <input type="date" name="due_date" required defaultValue={today} className={adminInput} />
                  </label>
                  <PayerSelect payers={payers} />
                </div>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

type Fee = { id: string; description: string; amount: number; currency: string; frequency: string; due_day: number | null; start_date: string; end_date: string | null; payer_user_id: string | null };

function FeeForm({ clientId, payers, fee, defaultCurrency, today }: { clientId: string; payers: Payer[]; fee?: Fee; defaultCurrency: string; today: string }) {
  return (
    <ActionForm action={saveFee} submitLabel={fee ? "Save fee" : "Add fee"}>
      <input type="hidden" name="client_id" value={clientId} />
      {fee && <input type="hidden" name="id" value={fee.id} />}
      <div className="mt-3 space-y-4">
        <label className="block text-sm font-medium text-brand-900">
          What it is for
          <input name="description" required minLength={2} maxLength={200} defaultValue={fee?.description ?? "Home care"} className={adminInput} />
        </label>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <label className="block text-sm font-medium text-brand-900">
            Amount
            <input name="amount" inputMode="decimal" required defaultValue={fee ? Number(fee.amount).toFixed(2) : ""} className={adminInput} />
          </label>
          <label className="block text-sm font-medium text-brand-900">
            Currency
            <select name="currency" defaultValue={fee?.currency ?? defaultCurrency} className={adminInput}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-brand-900">
            How often
            <select name="frequency" defaultValue={fee?.frequency ?? "monthly"} className={adminInput}>
              {Object.entries(FREQUENCIES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-brand-900">
            Day of the month due
            <input type="number" name="due_day" min={1} max={28} defaultValue={fee?.due_day ?? 1} className={adminInput} />
          </label>
        </div>
        <p className="-mt-2 text-xs text-muted">Monthly fees are due on this day. Weekly fees are due every 7 days from the start date. A one-off fee is due on the start date.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-brand-900">
            Start date
            <input type="date" name="start_date" required defaultValue={fee?.start_date ?? today} className={adminInput} />
          </label>
          <label className="block text-sm font-medium text-brand-900">
            End date <span className="font-normal text-muted">(optional)</span>
            <input type="date" name="end_date" defaultValue={fee?.end_date ?? ""} className={adminInput} />
          </label>
        </div>
        <PayerSelect payers={payers} value={fee ? fee.payer_user_id : undefined} />
      </div>
    </ActionForm>
  );
}
