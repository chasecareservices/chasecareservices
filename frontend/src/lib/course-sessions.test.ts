import { describe, expect, it } from "vitest";
import { placesLabel, sessionDates } from "./course-sessions";

describe("course dates", () => {
  it("writes single days and ranges", () => {
    expect(sessionDates("2027-02-13")).toBe("Sat 13 Feb 2027");
    expect(sessionDates("2027-02-13", "2027-02-13")).toBe("Sat 13 Feb 2027");
    expect(sessionDates("2027-02-13", "2027-02-14")).toBe("Sat 13 Feb – Sun 14 Feb 2027");
    expect(sessionDates("2026-12-30", "2027-01-02")).toBe("Wed 30 Dec 2026 – Sat 2 Jan 2027");
  });

  it("says how many places are left", () => {
    expect(placesLabel(null)).toBeNull();
    expect(placesLabel(0)).toBe("Full");
    expect(placesLabel(1)).toBe("1 place left");
    expect(placesLabel(5)).toBe("5 places left");
  });
});
