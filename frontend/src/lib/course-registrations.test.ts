import { describe, expect, it } from "vitest";
import { attendOptions, courseRegistrationError, eligibilityText, isLearnerType, isRegistrationStatus, learnerTypeLabel, professionLabel, statusLabel } from "./course-registrations";

describe("course registrations", () => {
  it("only offers the ways a course is delivered", () => {
    expect(attendOptions("in_person").map((m) => m.value)).toEqual(["in_person"]);
    expect(attendOptions("online").map((m) => m.value)).toEqual(["online"]);
    expect(attendOptions("blended").map((m) => m.value)).toEqual(["in_person", "online", "either"]);
  });

  it("labels people and statuses, with safe fallbacks", () => {
    expect(learnerTypeLabel("organisation")).toBe("An organisation");
    expect(learnerTypeLabel("nonsense")).toBe("Myself");
    expect(statusLabel("waitlist")).toBe("Waiting list");
    expect(isLearnerType("student")).toBe(true);
    expect(isLearnerType("admin")).toBe(false);
    expect(isRegistrationStatus("enrolled")).toBe(true);
    expect(isRegistrationStatus("deleted")).toBe(false);
  });

  it("explains database errors in plain words", () => {
    expect(courseRegistrationError("23505", "x")).toMatch(/already registered/);
    expect(courseRegistrationError("22023", "Consent is required")).toBe("Consent is required");
    expect(courseRegistrationError("P0002", undefined)).toMatch(/isn't open/);
    expect(courseRegistrationError("P0002", "That date is no longer available. Please choose another date.")).toMatch(/another date/);
    expect(courseRegistrationError("53400", undefined)).toMatch(/full/);
    expect(courseRegistrationError("XX000", "internal detail")).not.toMatch(/internal/);
  });
});

describe("eligibilityText", () => {
  it("is empty for open courses", () => {
    expect(eligibilityText([])).toBeNull();
    expect(eligibilityText(null)).toBeNull();
  });
  it("names the professions", () => {
    expect(eligibilityText(["health_worker", "teacher"])).toBe("Only for professional health workers and teachers");
    expect(eligibilityText(["teacher"])).toBe("Only for teachers");
  });
  it("labels a profession", () => {
    expect(professionLabel("health_worker")).toBe("A professional health worker");
    expect(professionLabel("nope")).toBeNull();
  });
});
