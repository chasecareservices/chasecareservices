import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getSession } from "@/lib/admin/session";
import { RECEIPT_NUMBER } from "@/lib/billing";
import { getSiteSettings } from "@/lib/content";
import { type ReceiptData, receiptPdf } from "@/lib/receipt-pdf";

/** Payments staff without client access read the name through the billing lookup. */
async function clientName(supabase: SupabaseClient<Database>, id: string) {
  const { data } = await supabase.rpc("billing_clients");
  return (data ?? []).find((c) => c.id === id)?.full_name ?? "";
}

/** Everything a receipt shows, read with whichever client is given (Row Level Security applies to a user's client). */
export async function loadReceipt(supabase: SupabaseClient<Database>, number: string): Promise<ReceiptData | null> {
  const { data: p } = await supabase
    .from("care_payments")
    .select("id, created_at, bill_id, receipt_number, client_id, paid_on, amount, currency, method, reference, payer_name, voided_at, void_reason, client:care_clients(full_name), bill:care_bills(number, description, amount, paid_amount, status)")
    .eq("receipt_number", number)
    .maybeSingle();
  if (!p) return null;
  const settings = await getSiteSettings();
  // What had been paid on the bill up to and including this payment, so older receipts don't change later.
  let paidSoFar = 0;
  if (p.bill_id && !p.voided_at) {
    const { data: earlier } = await supabase.from("care_payments").select("amount").eq("bill_id", p.bill_id).is("voided_at", null).lte("created_at", p.created_at);
    paidSoFar = Math.round((earlier ?? []).reduce((sum, x) => sum + Number(x.amount), 0) * 100) / 100;
  }
  const bill = p.bill as unknown as { number: string; description: string; amount: number; paid_amount: number; status: string } | null;
  return {
    receipt_number: p.receipt_number,
    paid_on: p.paid_on,
    amount: Number(p.amount),
    currency: p.currency,
    method: p.method,
    reference: p.reference,
    payer_name: p.payer_name,
    client_name: (p.client as unknown as { full_name: string } | null)?.full_name ?? (await clientName(supabase, p.client_id)),
    bill: bill ? { ...bill, amount: Number(bill.amount), paid_amount: paidSoFar } : null,
    voided: p.voided_at ? { reason: p.void_reason ?? "" } : null,
    org: { name: settings.organisation_name || "Chase Care Services", address: settings.address ?? null, phone: settings.phone ?? null, email: settings.email ?? null },
  };
}

/** GET handler body shared by the dashboard and family portal receipt links. */
export async function receiptResponse(request: Request, number: string, loginPath: string) {
  if (!RECEIPT_NUMBER.test(number)) return new NextResponse("Not found", { status: 404 });
  const session = await getSession();
  if (session.kind === "signed-out") return NextResponse.redirect(new URL(loginPath, request.url));
  const data = await loadReceipt(session.supabase, number);
  if (!data) return new NextResponse("Not found", { status: 404 });
  const bytes = await receiptPdf(data, (process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin).replace(/\/$/, ""));
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
