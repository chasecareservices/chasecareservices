import { describe, expect, it } from "vitest";
import { balance, billState, daysBetween, formatMoney, formatTotals, parseAmount, RECEIPT_NUMBER, reminderDue, totalsByCurrency } from "./billing";

describe("billing helpers", () => {
  it("formats money per currency", () => {
    expect(formatMoney(1500, "GHS")).toBe("GH₵1,500.00");
    expect(formatMoney("75.5", "GBP")).toBe("£75.50");
    expect(formatMoney(20, "USD")).toBe("$20.00");
    expect(formatMoney(1500, "GHS", true)).toBe("GHS 1,500.00");
  });

  it("reads typed amounts", () => {
    expect(parseAmount("1,500")).toBe(1500);
    expect(parseAmount("GH₵ 20.5")).toBe(20.5);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("1.234")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });

  it("never mixes currencies when adding up", () => {
    const rows = [
      { currency: "USD", amount: 10 },
      { currency: "GHS", amount: "1000.10" },
      { currency: "GHS", amount: 0.2 },
      { currency: "GBP", amount: 5 },
    ];
    expect(totalsByCurrency(rows, (r) => r.amount)).toEqual([
      { currency: "GHS", total: 1000.3 },
      { currency: "GBP", total: 5 },
      { currency: "USD", total: 10 },
    ]);
    expect(formatTotals(totalsByCurrency(rows, (r) => r.amount))).toBe("GH₵1,000.30 + £5.00 + $10.00");
    expect(formatTotals([])).toBe("Nothing");
  });

  it("works out balance and state", () => {
    const bill = { amount: 1500, paid_amount: 1000, status: "open", due_date: "2026-12-05" };
    expect(balance(bill)).toBe(500);
    expect(billState(bill, "2026-12-05")).toBe("open");
    expect(billState(bill, "2026-12-06")).toBe("overdue");
    expect(billState({ ...bill, status: "paid", paid_amount: 1500 }, "2027-01-01")).toBe("paid");
    expect(billState({ ...bill, status: "void" }, "2027-01-01")).toBe("void");
    expect(daysBetween("2026-12-05", "2026-12-12")).toBe(7);
  });

  it("recognises receipt numbers", () => {
    expect(RECEIPT_NUMBER.test("CCS-RCT-2026-0001")).toBe(true);
    expect(RECEIPT_NUMBER.test("CCS-2026-00001")).toBe(false);
  });
});

describe("reminderDue", () => {
  const bill = { amount: 100, paid_amount: 0, status: "open", due_date: "2026-12-05", reminders_sent: 0, last_reminder_at: null as string | null };
  it("starts the day after the due date", () => {
    expect(reminderDue(bill, "2026-12-05")).toBe(false);
    expect(reminderDue(bill, "2026-12-06")).toBe(true);
  });
  it("waits 7 days between reminders", () => {
    const sent = { ...bill, reminders_sent: 1, last_reminder_at: "2026-12-06T08:23:00Z" };
    expect(reminderDue(sent, "2026-12-12")).toBe(false);
    expect(reminderDue(sent, "2026-12-13")).toBe(true);
  });
  it("stops after 4, and for paid or void bills", () => {
    expect(reminderDue({ ...bill, reminders_sent: 4, last_reminder_at: "2026-12-01T00:00:00Z" }, "2027-01-30")).toBe(false);
    expect(reminderDue({ ...bill, paid_amount: 100, status: "paid" }, "2026-12-20")).toBe(false);
    expect(reminderDue({ ...bill, status: "void" }, "2026-12-20")).toBe(false);
  });
});
