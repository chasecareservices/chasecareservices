import { describe, expect, it } from "vitest";
import { DEFAULT_STEPS, servicePricing, serviceSteps, splitStep } from "./service-page";

describe("service pages", () => {
  it("uses the service's own steps, or the standard ones for its group", () => {
    expect(serviceSteps({ service_group: "care", how_it_works: ["Call us", " ", "We visit"] })).toEqual(["Call us", "We visit"]);
    expect(serviceSteps({ service_group: "diaspora", how_it_works: [] })).toEqual(DEFAULT_STEPS.diaspora);
    expect(serviceSteps({ service_group: "unknown" })).toEqual(DEFAULT_STEPS.care);
  });

  it("uses the service's own pricing, or the standard wording", () => {
    expect(servicePricing({ service_group: "care", pricing: " From GH₵ 250 per visit " })).toBe("From GH₵ 250 per visit");
    expect(servicePricing({ service_group: "respite", pricing: "" })).toMatch(/length of the stay/);
  });

  it("splits a step into its name and details", () => {
    expect(splitStep("Free care assessment: we visit you.")).toEqual(["Free care assessment", "We visit you."]);
    expect(splitStep("We confirm the dates.")).toEqual(["We confirm the dates.", ""]);
  });
});
