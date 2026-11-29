import { describe, expect, it } from "vitest";
import { documentMessage, familyUpdateMessage, visitCancelledMessage, visitsBookedMessage } from "./push-messages";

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
