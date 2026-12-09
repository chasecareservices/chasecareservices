import { receiptResponse } from "@/lib/receipts";

/** A payment receipt (PDF) for the family member who paid. */
export async function GET(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return receiptResponse(request, number, "/family/login?next=/family/payments");
}
