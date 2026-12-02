import { describe, expect, it } from "vitest";
import { carePlanChangedAt, readState } from "./care-plan-reads";

describe("carePlanChangedAt", () => {
  it("is the latest of the plan and its documents", () => {
    expect(carePlanChangedAt("2026-12-01T10:00:00Z", [{ created_at: "2026-11-30T10:00:00Z" }, { created_at: "2026-11-01T00:00:00Z", updated_at: "2026-12-02T09:00:00Z" }])).toBe("2026-12-02T09:00:00Z");
  });
  it("is empty when there is no plan and no documents", () => {
    expect(carePlanChangedAt(null, [])).toBeNull();
  });
});

describe("readState", () => {
  it("asks caregivers to read a new or changed plan", () => {
    expect(readState(null, null)).toBe("none");
    expect(readState("2026-12-01T10:00:00Z", null)).toBe("unread");
    expect(readState("2026-12-02T10:00:00Z", "2026-12-01T10:00:00Z")).toBe("updated");
    expect(readState("2026-12-01T10:00:00Z", "2026-12-01T11:00:00Z")).toBe("read");
  });
});
