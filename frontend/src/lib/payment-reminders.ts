import "server-only";
import { MAX_REMINDERS, balance, formatMoney, formatTotals, reminderDue, shortDate, totalsByCurrency } from "@/lib/billing";
import { paymentReminderEmail } from "@/lib/email/alerts";
import { sendEmail } from "@/lib/email/send";
import { sendPush } from "@/lib/push";
import { paymentReminderMessage } from "@/lib/push-messages";
import { createSecretClient } from "@/lib/supabase/server-auth";

export type PaymentReminderRun = { billsMade: number; payersReminded: number; billsReminded: number; skipped?: "no-key" | "not-configured" };

/**
 * Once a day: makes the bills due in the next week, then reminds each paying family member about
 * their overdue bills (one email and one phone notification for all of them). A bill gets a reminder
 * the day after it is due and then every 7 days, 4 at most, unless the office paused reminders for
 * the client. Safe to run more than once a day.
 */
export async function runPaymentReminders(site: string, phone: string | null, today = new Date().toISOString().slice(0, 10)): Promise<PaymentReminderRun> {
  const admin = createSecretClient();
  if (!admin) return { billsMade: 0, payersReminded: 0, billsReminded: 0, skipped: "no-key" };
  const { data: made } = await admin.rpc("create_due_bills", {});
  const billsMade = Number(made ?? 0);

  const { data: overdue } = await admin
    .from("care_bills")
    .select("id, number, description, amount, paid_amount, currency, due_date, status, payer_user_id, reminders_sent, last_reminder_at, client:care_clients(is_active, billing_reminders_paused)")
    .eq("status", "open")
    .lt("due_date", today)
    .not("payer_user_id", "is", null)
    .order("due_date");
  const eligible = (overdue ?? []).filter((b) => {
    const c = b.client as { is_active: boolean; billing_reminders_paused: boolean } | null;
    return c && !c.billing_reminders_paused;
  });

  const byPayer = new Map<string, typeof eligible>();
  for (const b of eligible) byPayer.set(b.payer_user_id!, [...(byPayer.get(b.payer_user_id!) ?? []), b]);

  let payersReminded = 0;
  let billsReminded = 0;
  let notConfigured = false;
  for (const [payer, bills] of byPayer) {
    const due = bills.filter((b) => reminderDue(b, today));
    if (!due.length) continue;
    // The email lists every overdue bill this person has, so the total is right.
    const listed = bills;
    const final = due.every((b) => b.reminders_sent + 1 >= MAX_REMINDERS);
    const [{ data: user }, { data: profile }] = await Promise.all([
      admin.auth.admin.getUserById(payer),
      admin.from("profiles").select("full_name, is_active").eq("id", payer).maybeSingle(),
    ]);
    if (profile && profile.is_active === false) continue;
    const email = user?.user?.email;
    let reached = false;
    if (email) {
      const res = await sendEmail({
        to: [email],
        ...paymentReminderEmail(
          {
            first_name: (profile?.full_name ?? "").replace(/\s*\(.*\)$/, "").split(/\s+/)[0] || "there",
            bills: listed.map((b) => ({ number: b.number, description: b.description, due: shortDate(b.due_date), left: formatMoney(balance(b), b.currency) })),
            total: formatTotals(totalsByCurrency(listed, balance)),
            final,
            phone,
          },
          site,
        ),
      });
      if (res.reason === "not-configured") notConfigured = true;
      reached = res.sent;
    }
    const pushed = (await sendPush([payer], "family", paymentReminderMessage(final))).sent > 0;
    // Counts as a reminder only once it reached them, by email or on their phone.
    if (!reached && !pushed) continue;
    payersReminded++;
    for (const b of due) {
      await admin.from("care_bills").update({ reminders_sent: b.reminders_sent + 1, last_reminder_at: new Date().toISOString() }).eq("id", b.id);
      billsReminded++;
    }
  }
  return { billsMade, payersReminded, billsReminded, ...(notConfigured && !payersReminded ? { skipped: "not-configured" as const } : {}) };
}
