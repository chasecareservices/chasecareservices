import { receiptResponse } from "@/lib/receipts";

/** A payment receipt (PDF) for staff with the Payments permission. */
export async function GET(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return receiptResponse(request, number, "/admin/login?next=/admin/payments");
}
