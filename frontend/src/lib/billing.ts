/** Fees, bills and payments: shared helpers for the dashboard, family portal, receipts and emails. */

export const CURRENCIES = ["GHS", "GBP", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const isCurrency = (v: unknown): v is Currency => typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);

export const FREQUENCIES = { monthly: "Every month", weekly: "Every week", one_off: "Once" } as const;
export type Frequency = keyof typeof FREQUENCIES;
export const isFrequency = (v: unknown): v is Frequency => typeof v === "string" && v in FREQUENCIES;

export const METHODS = {
  mobile_money: "Mobile money",
  bank_transfer: "Bank transfer",
  cash: "Cash",
  card: "Card",
  cheque: "Cheque",
  other: "Other",
} as const;
export type Method = keyof typeof METHODS;
export const isMethod = (v: unknown): v is Method => typeof v === "string" && v in METHODS;

const SYMBOL: Record<Currency, string> = { GHS: "GH₵", GBP: "£", USD: "$" };

/** "GH₵1,500.00", "£75.50", "$20.00". `plain` uses letters for PDFs ("GHS 1,500.00"), whose fonts lack ₵. */
export function formatMoney(amount: number | string, currency: string, plain = false) {
  const n = Number(amount);
  const value = (Number.isFinite(n) ? n : 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (plain || !isCurrency(currency)) return `${currency} ${value}`;
  return `${SYMBOL[currency]}${value}`;
}

/** Reads an amount typed by a person ("1,500", "1500.5", "GH₵ 20") as a number with two decimals, or null. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[^\d.]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Math.round(Number(cleaned) * 100) / 100;
  return n > 0 && n < 100_000_000 ? n : null;
}

/** Adds amounts per currency (never mixing them): [{currency: "GHS", total: 3000}, …] in GHS, GBP, USD order. */
export function totalsByCurrency<T extends { currency: string }>(rows: T[], amount: (row: T) => number | string) {
  const sums = new Map<string, number>();
  for (const r of rows) sums.set(r.currency, Math.round(((sums.get(r.currency) ?? 0) + Number(amount(r))) * 100) / 100);
  const order = (c: string) => (isCurrency(c) ? CURRENCIES.indexOf(c) : 99);
  return [...sums.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([currency, total]) => ({ currency, total }));
}

/** "GH₵3,000.00 + £150.00", or "Nothing" */
export function formatTotals(totals: { currency: string; total: number }[], empty = "Nothing") {
  const nonZero = totals.filter((t) => t.total !== 0);
  return nonZero.length ? nonZero.map((t) => formatMoney(t.total, t.currency)).join(" + ") : empty;
}

export type BillLike = { amount: number | string; paid_amount: number | string; status: string; due_date: string };

export const balance = (b: BillLike) => Math.max(0, Math.round((Number(b.amount) - Number(b.paid_amount)) * 100) / 100);

/** open / overdue / paid / void, from the bill and today's date (YYYY-MM-DD). */
export function billState(b: BillLike, today: string): "open" | "overdue" | "paid" | "void" {
  if (b.status === "void") return "void";
  if (b.status === "paid" || balance(b) === 0) return "paid";
  return b.due_date < today ? "overdue" : "open";
}

export const BILL_STATE_LABEL = { open: "Due", overdue: "Overdue", paid: "Paid", void: "Void" } as const;

/** Whole days between two YYYY-MM-DD dates (b − a). */
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** "5 December 2026" */
export function shortDate(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export const RECEIPT_NUMBER = /^CCS-RCT-\d{4}-\d{4,}$/;

export const MAX_REMINDERS = 4;
export const REMINDER_GAP_DAYS = 7;

/**
 * Is an overdue reminder due today? The first goes the day after the due date, then one every
 * 7 days, 4 at most. Counts from the last one sent, so a missed day never sends two at once.
 */
export function reminderDue(b: BillLike & { reminders_sent: number; last_reminder_at: string | null }, today: string) {
  if (billState(b, today) !== "overdue" || b.reminders_sent >= MAX_REMINDERS) return false;
  if (!b.last_reminder_at) return true;
  return daysBetween(b.last_reminder_at.slice(0, 10), today) >= REMINDER_GAP_DAYS;
}
