import { describe, expect, it } from "vitest";
import { addMonths, buildCarePlan } from "./care-plan-builder";
import type { Section } from "./assessments";

const sections: Section[] = [
  {
    id: "s1",
    title: "About",
    questions: [
      { id: "q1", label: "What matters most to them?", type: "long", plan: "about_me" },
      { id: "q2", label: "Support needed", type: "multi", options: ["Personal care", "Companionship"], plan: "visit_tasks" },
      { id: "q3", label: "Goals", type: "long", plan: "goals" },
      { id: "q4", label: "Risks identified", type: "multi", options: ["Falls", "Choking"], plan: "risks" },
      { id: "q5", label: "Who manages the medication?", type: "choice", options: ["Family", "Carer to give"], plan: "medication_notes" },
      { id: "q6", label: "Not copied", type: "short" },
    ],
  },
];

describe("buildCarePlan", () => {
  it("copies tagged answers into the right parts of the plan", () => {
    const plan = buildCarePlan(
      { about_me: null, goals: ["Stay safe at home"], visit_tasks: ["Write the daily log"], risks: "Call the office about any change.", medication_notes: null, review_months: 6 },
      sections,
      { q1: "Church on Sunday, jollof rice", q2: ["Personal care", "Companionship"], q3: "- Walk to the gate\n- stay safe at home", q4: ["Falls"], q5: "Carer to give", q6: "secret" },
      "2026-08-31",
    );
    expect(plan.about_me).toBe("What matters most to them?: Church on Sunday, jollof rice");
    expect(plan.goals).toEqual(["Walk to the gate", "stay safe at home"]);
    expect(plan.visit_tasks).toEqual(["Write the daily log", "Personal care", "Companionship"]);
    expect(plan.risks).toBe("Risks identified: Falls\n\nCall the office about any change.");
    expect(plan.medication_notes).toBe("Who manages the medication?: Carer to give");
    expect(plan.review_date).toBe("2027-02-28");
    expect(JSON.stringify(plan)).not.toContain("secret");
  });
  it("adds months", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-12-09", 3)).toBe("2027-03-09");
  });
});
