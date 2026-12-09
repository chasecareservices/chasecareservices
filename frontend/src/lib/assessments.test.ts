import { describe, expect, it } from "vitest";
import { answerText, cleanAnswers, missingRequired, newId, progress, validateSections, type Section } from "@/lib/assessments";

const form: Section[] = [
  {
    id: "s1",
    title: "About",
    questions: [
      { id: "q1", label: "Name", type: "short", required: true },
      { id: "q2", label: "Mobility", type: "choice", options: ["Walks", "Wheelchair"], required: true },
      { id: "q3", label: "Equipment", type: "multi", options: ["Stick", "Frame"] },
      { id: "q4", label: "Falls?", type: "yesno" },
      { id: "q5", label: "Need", type: "scale" },
      { id: "q6", label: "Start", type: "date" },
      { id: "q7", label: "Age", type: "number" },
    ],
  },
];

describe("validateSections", () => {
  it("accepts a good form and tidies it", () => {
    const r = validateSections([{ id: "s1", title: " About ", questions: [{ id: "q1", label: " Pick ", type: "choice", options: [" A ", "A", "B", ""], help: "" }] }]);
    expect(r).toEqual({ sections: [{ id: "s1", title: "About", questions: [{ id: "q1", label: "Pick", type: "choice", options: ["A", "B"] }] }] });
  });
  it("explains what to fix", () => {
    expect(validateSections([])).toEqual({ error: "Add at least one section." });
    expect(validateSections([{ id: "s1", title: "", questions: [] }])).toEqual({ error: "Section 1 needs a title." });
    expect(validateSections([{ id: "s1", title: "A", questions: [{ id: "q1", label: "Pick", type: "choice", options: [] }] }])).toEqual({
      error: '"A", question 1 needs at least one option to choose from.',
    });
    expect(validateSections([{ id: "s1", title: "A", questions: [{ id: "q1", label: "X", type: "html" }] }])).toEqual({ error: '"A", question 1 has an unknown answer type.' });
  });
  it("refuses repeated ids", () => {
    expect(validateSections([{ id: "s1", title: "A", questions: [{ id: "s1", label: "X", type: "short" }] }])).toHaveProperty("error");
  });
  it("makes ids the database accepts", () => {
    expect(newId("q")).toMatch(/^q_[a-z0-9]{8}$/);
  });
});

describe("answers", () => {
  it("keeps only valid answers", () => {
    expect(
      cleanAnswers(form, { q1: "Akosua", q2: "Flying", q3: ["Stick", "Rocket", "Stick"], q4: "maybe", q5: "4", q6: "2026-12-01", q7: "82", other: "x" }),
    ).toEqual({ q1: "Akosua", q3: ["Stick"], q5: "4", q6: "2026-12-01", q7: "82" });
    expect(cleanAnswers(form, "nonsense")).toEqual({});
  });
  it("finds unanswered required questions", () => {
    expect(missingRequired(form, { q1: "  " }).map((m) => m.question.id)).toEqual(["q1", "q2"]);
    expect(missingRequired(form, { q1: "A", q2: "Walks" })).toEqual([]);
  });
  it("counts progress", () => {
    expect(progress(form, { q1: "A", q3: [] })).toEqual({ answered: 1, total: 7 });
  });
  it("shows answers as words", () => {
    expect(answerText(form[0].questions[2], ["Stick", "Frame"])).toBe("Stick, Frame");
    expect(answerText(form[0].questions[3], "no")).toBe("No");
    expect(answerText(form[0].questions[4], "3")).toBe("3 out of 5");
    expect(answerText(form[0].questions[5], "2026-12-01")).toBe("1 December 2026");
    expect(answerText(form[0].questions[0], undefined)).toBe("");
  });
});
