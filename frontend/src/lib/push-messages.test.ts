import { describe, expect, it } from "vitest";
import { documentMessage, familyUpdateMessage, visitCancelledMessage, visitsBookedMessage } from "./push-messages";
import { agreementSentMessage, paymentReceivedMessage, paymentReminderMessage } from "./push-messages";

describe("notification wording", () => {
  it("describes booked visits", () => {
    expect(visitsBookedMessage(["2026-12-01"], "09:00:00", "13:00").body).toBe("Tue 1 Dec, 09:00–13:00. Open the app for the details.");
    const many = visitsBookedMessage(["2026-12-10", "2026-12-01", "2026-12-03"], "09:00", "13:00");
    expect(many.title).toBe("3 new visits booked");
    expect(many.body).toContain("From Tue 1 Dec");
  });
  it("names the cancelled visit", () => {
    expect(visitCancelledMessage("2026-12-03", "14:30:00").body).toBe("Your visit on Thu 3 Dec at 14:30 has been cancelled by the office.");
  });
  it("links families to the update without health details", () => {
    const m = familyUpdateMessage("abc", "2026-12-01");
    expect(m.url).toBe("/family/report/abc");
    expect(m.body).not.toMatch(/mood|concern|medic/i);
  });
  it("words document reminders with the expiry date", () => {
    expect(documentMessage("first aid certificate", "2026-12-23", "2026-11-29").body).toBe("Your first aid certificate expires on Wed 23 Dec. Please renew it.");
    const gone = documentMessage("police check", "2026-11-20", "2026-11-29");
    expect(gone.title).toBe("Document expired");
    expect(gone.body).toBe("Your police check expired on Fri 20 Nov. Please send the new details.");
  });
});

describe("assessment messages", () => {
  it("give the visit time but nothing about the person", async () => {
    const { assessmentBookedMessage, assessmentReturnedMessage } = await import("@/lib/push-messages");
    expect(assessmentBookedMessage("2026-12-10T10:30:00Z")).toEqual({
      title: "New assessment visit",
      body: "Thu 10 Dec, 10:30. Open the app for the details.",
      url: "/portal/assessments",
      tag: "assessments",
    });
    expect(assessmentBookedMessage(null).body).toBe("Open the app for the details.");
    expect(assessmentReturnedMessage().url).toBe("/portal/assessments");
  });
});

describe("agreementSentMessage", () => {
  it("links to the agreement and says nothing private", () => {
    const m = agreementSentMessage("abc");
    expect(m.url).toBe("/family/agreements/abc");
    expect(m.body).not.toMatch(/GHS|£|\$/);
  });
});

describe("paymentReceivedMessage", () => {
  it("gives the receipt number and no amounts or health details", () => {
    const m = paymentReceivedMessage("CCS-RCT-2026-0001");
    expect(m.title).toBe("Payment received");
    expect(m.body).toContain("CCS-RCT-2026-0001");
    expect(m.url).toBe("/family/payments");
    expect(m.body).not.toMatch(/\d+\.\d{2}/);
  });
});

describe("paymentReminderMessage", () => {
  it("says nothing about amounts or care details", () => {
    expect(paymentReminderMessage(false).body).not.toMatch(/\d/);
    expect(paymentReminderMessage(true).body).toContain("last reminder");
  });
});
