"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/admin/session";
import { isCurrency, isFrequency, isMethod, parseAmount } from "@/lib/billing";
import { notifyPaymentReceived } from "@/lib/email/notify";

type Result = { error: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const clientPage = (id: string, saved: string, anchor = "") => `/admin/payments/client/${id}?saved=${saved}${anchor}`;

// ---------- Fees ----------

export async function saveFee(formData: FormData): Promise<Result> {
  const id = String(formData.get("id") ?? "");
  const staff = await requirePermission(UUID.test(id) ? "payments.edit" : "payments.create");
  const clientId = String(formData.get("client_id") ?? "");
  const description = str(formData, "description", 200);
  const amount = parseAmount(str(formData, "amount", 20));
  const currency = String(formData.get("currency") ?? "");
  const frequency = String(formData.get("frequency") ?? "");
  const dueDay = Number(formData.get("due_day") ?? 0);
  const start = String(formData.get("start_date") ?? "");
  const end = String(formData.get("end_date") ?? "");
  const payer = String(formData.get("payer_user_id") ?? "");
  if (!UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  if (description.length < 2) return { error: "Say what the fee is for, e.g. Home care." };
  if (amount === null) return { error: "Enter the amount, e.g. 1500 or 1500.50." };
  if (!isCurrency(currency)) return { error: "Choose the currency." };
  if (!isFrequency(frequency)) return { error: "Choose how often it is paid." };
  if (frequency === "monthly" && !(dueDay >= 1 && dueDay <= 28)) return { error: "Choose the day of the month it is due (1 to 28)." };
  if (!DATE.test(start)) return { error: frequency === "one_off" ? "Enter the date it is due." : "Enter the date the fee starts." };
  if (end && (!DATE.test(end) || end < start)) return { error: "The end date must be after the start date." };
  const row = {
    client_id: clientId,
    description,
    amount,
    currency,
    frequency,
    due_day: frequency === "monthly" ? dueDay : null,
    start_date: start,
    end_date: end || null,
    payer_user_id: UUID.test(payer) ? payer : null,
  };
  const { error } = UUID.test(id)
    ? await staff.supabase.from("care_fees").update(row).eq("id", id).eq("client_id", clientId)
    : await staff.supabase.from("care_fees").insert({ ...row, created_by: staff.user.id });
  if (error) return { error: "The fee could not be saved. Please try again." };
  // Make any bills that are due now, so the office sees them straight away.
  if (staff.can("payments.create")) await staff.supabase.rpc("create_due_bills", {});
  revalidatePath("/admin/payments", "layout");
  redirect(clientPage(clientId, UUID.test(id) ? "fee" : "fee-new", "#fees"));
}

export async function stopFee(formData: FormData): Promise<Result> {
  const staff = await requirePermission("payments.edit");
  const id = String(formData.get("id") ?? "");
  const clientId = String(formData.get("client_id") ?? "");
  if (!UUID.test(id) || !UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  const restart = formData.get("restart") === "1";
  const { error } = await staff.supabase.from("care_fees").update({ is_active: restart }).eq("id", id);
  if (error) return { error: "The fee could not be changed. Please try again." };
  revalidatePath("/admin/payments", "layout");
  redirect(clientPage(clientId, restart ? "fee-restarted" : "fee-stopped", "#fees"));
}

// ---------- Bills ----------

export async function createDueBills(): Promise<Result> {
  const staff = await requirePermission("payments.create");
  const { data, error } = await staff.supabase.rpc("create_due_bills", {});
  if (error) return { error: "The bills could not be made. Please try again." };
  revalidatePath("/admin/payments", "layout");
  redirect(`/admin/payments?made=${Number(data ?? 0)}`);
}

export async function createBill(formData: FormData): Promise<Result> {
  const staff = await requirePermission("payments.create");
  const clientId = String(formData.get("client_id") ?? "");
  const description = str(formData, "description", 300);
  const amount = parseAmount(str(formData, "amount", 20));
  const currency = String(formData.get("currency") ?? "");
  const due = String(formData.get("due_date") ?? "");
  const payer = String(formData.get("payer_user_id") ?? "");
  if (!UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  if (description.length < 2) return { error: "Say what the bill is for." };
  if (amount === null) return { error: "Enter the amount, e.g. 1500 or 1500.50." };
  if (!isCurrency(currency)) return { error: "Choose the currency." };
  if (!DATE.test(due)) return { error: "Enter the date it is due." };
  const { error } = await staff.supabase.from("care_bills").insert({
    number: "pending",
    client_id: clientId,
    description,
    amount,
    currency,
    due_date: due,
    payer_user_id: UUID.test(payer) ? payer : null,
  });
  if (error) return { error: "The bill could not be made. Please try again." };
  revalidatePath("/admin/payments", "layout");
  redirect(clientPage(clientId, "bill", "#bills"));
}

export async function voidBill(formData: FormData): Promise<Result> {
  const staff = await requirePermission("payments.edit");
  const id = String(formData.get("id") ?? "");
  const clientId = String(formData.get("client_id") ?? "");
  const reason = str(formData, "void_reason", 500);
  if (!UUID.test(id) || !UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  if (reason.length < 3) return { error: "Say why the bill is being made void." };
  const { error } = await staff.supabase.from("care_bills").update({ status: "void", void_reason: reason }).eq("id", id);
  if (error?.message.includes("has payments")) return { error: "This bill has payments. Make those void first." };
  if (error) return { error: "The bill could not be made void. Please try again." };
  revalidatePath("/admin/payments", "layout");
  redirect(clientPage(clientId, "bill-void", "#bills"));
}

// ---------- Payments ----------

export async function recordPayment(formData: FormData): Promise<Result> {
  const staff = await requirePermission("payments.create");
  const clientId = String(formData.get("client_id") ?? "");
  const billId = String(formData.get("bill_id") ?? "");
  const amount = parseAmount(str(formData, "amount", 20));
  const method = String(formData.get("pay_method") ?? "");
  const paidOn = String(formData.get("paid_on") ?? "");
  const payerName = str(formData, "payer_name", 120);
  const reference = str(formData, "reference", 120);
  const notes = str(formData, "notes", 1000);
  let currency = String(formData.get("currency") ?? "");
  let payerUser = String(formData.get("payer_user_id") ?? "");
  if (!UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  if (amount === null) return { error: "Enter the amount received, e.g. 1500 or 1500.50." };
  if (!isMethod(method)) return { error: "Choose how it was paid." };
  if (!DATE.test(paidOn)) return { error: "Enter the date it was paid." };
  if (payerName.length < 2) return { error: "Enter the name of the person who paid." };
  if (UUID.test(billId)) {
    const { data: bill } = await staff.supabase.from("care_bills").select("currency, amount, paid_amount, payer_user_id, status").eq("id", billId).eq("client_id", clientId).maybeSingle();
    if (!bill || bill.status === "void") return { error: "That bill could not be found." };
    if (amount > Number(bill.amount) - Number(bill.paid_amount) + 0.001) return { error: "That is more than is left to pay on this bill. Record the extra without a bill, or check the amount." };
    currency = bill.currency;
    payerUser = payerUser || bill.payer_user_id || "";
  }
  if (!isCurrency(currency)) return { error: "Choose the currency." };
  const { data, error } = await staff.supabase
    .from("care_payments")
    .insert({
      receipt_number: "pending",
      client_id: clientId,
      bill_id: UUID.test(billId) ? billId : null,
      amount,
      currency,
      method,
      paid_on: paidOn,
      payer_name: payerName,
      payer_user_id: UUID.test(payerUser) ? payerUser : null,
      reference: reference || null,
      notes: notes || null,
    })
    .select("id, receipt_number")
    .single();
  if (error?.message.includes("future")) return { error: "The payment date can't be in the future." };
  if (error || !data) return { error: "The payment could not be recorded. Please try again." };
  if (formData.get("send_receipt") === "on") await notifyPaymentReceived(data.id).catch(() => undefined);
  revalidatePath("/admin/payments", "layout");
  redirect(`/admin/payments/client/${clientId}?saved=paid&receipt=${data.receipt_number}#payments`);
}

export async function voidPayment(formData: FormData): Promise<Result> {
  const staff = await requirePermission("payments.edit");
  const id = String(formData.get("id") ?? "");
  const clientId = String(formData.get("client_id") ?? "");
  const reason = str(formData, "void_reason", 500);
  if (!UUID.test(id) || !UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  if (reason.length < 3) return { error: "Say why the payment is being made void." };
  const { error } = await staff.supabase.from("care_payments").update({ voided_at: new Date().toISOString(), void_reason: reason }).eq("id", id);
  if (error) return { error: "The payment could not be made void. Please try again." };
  revalidatePath("/admin/payments", "layout");
  redirect(clientPage(clientId, "payment-void", "#payments"));
}

export async function resendReceipt(formData: FormData): Promise<Result> {
  const staff = await requirePermission("payments.view");
  const id = String(formData.get("id") ?? "");
  const clientId = String(formData.get("client_id") ?? "");
  if (!UUID.test(id) || !UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  // Checks the user can see it (RLS), then clears the "emailed" mark so it is sent again.
  const { data } = await staff.supabase.from("care_payments").select("id, payer_user_id, voided_at").eq("id", id).maybeSingle();
  if (!data) return { error: "That payment could not be found." };
  if (!data.payer_user_id) return { error: "No family member is set as the payer, so there is no one to send it to." };
  if (data.voided_at) return { error: "This payment is void." };
  const { error } = await staff.supabase.from("care_payments").update({ emailed_at: null }).eq("id", id);
  if (error) return { error: "The receipt could not be sent. Please try again." };
  await notifyPaymentReceived(id).catch(() => undefined);
  redirect(clientPage(clientId, "resent", "#payments"));
}

export async function setReminders(formData: FormData): Promise<Result> {
  const staff = await requirePermission("payments.edit");
  const clientId = String(formData.get("client_id") ?? "");
  const paused = formData.get("paused") === "1";
  if (!UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  const { error } = await staff.supabase.rpc("set_billing_reminders", { client: clientId, paused, note: str(formData, "note", 300) || undefined });
  if (error) return { error: "The reminders could not be changed. Please try again." };
  revalidatePath("/admin/payments", "layout");
  redirect(clientPage(clientId, paused ? "reminders-paused" : "reminders-on", "#reminders"));
}
