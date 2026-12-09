/**
 * Builds a first care plan from a care plan template plus the answers in an approved
 * assessment. Questions tagged with a care plan field ("plan") have their answers
 * copied in. The office then reads and edits the plan before carers see it.
 */
import { answerText, type Answers, type Section } from "./assessments";

export type PlanTemplate = {
  about_me: string | null;
  goals: string[];
  visit_tasks: string[];
  risks: string | null;
  medication_notes: string | null;
  review_months: number;
};

export type CarePlanDraft = {
  about_me: string | null;
  goals: string[];
  visit_tasks: string[];
  risks: string | null;
  medication_notes: string | null;
  review_date: string;
};

const cap = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const joinText = (parts: (string | null | undefined)[], max: number) => {
  const text = parts.map((p) => p?.trim()).filter(Boolean).join("\n\n");
  return text ? cap(text, max) : null;
};
const uniq = (items: string[]) => {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = i.toLowerCase();
    if (!i || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** today: "YYYY-MM-DD". The review date is `review_months` later (same day of month, clamped). */
export function addMonths(today: string, months: number): string {
  const [y, m, d] = today.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

export function buildCarePlan(template: PlanTemplate, sections: Section[], answers: Answers, today: string): CarePlanDraft {
  const text: Record<"about_me" | "risks" | "medication_notes", string[]> = { about_me: [], risks: [], medication_notes: [] };
  const goals: string[] = [];
  const tasks: string[] = [];
  for (const q of sections.flatMap((s) => s.questions)) {
    if (!q.plan) continue;
    const a = answers[q.id];
    const words = answerText(q, a);
    if (!words) continue;
    if (q.plan === "goals" || q.plan === "visit_tasks") {
      const items = Array.isArray(a)
        ? a
        : words
            .split(/\n+/)
            .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
            .filter(Boolean);
      (q.plan === "goals" ? goals : tasks).push(...items.map((i) => cap(i, 200)));
    } else {
      text[q.plan].push(`${q.label}: ${words}`);
    }
  }
  return {
    about_me: joinText([template.about_me, text.about_me.join("\n")], 2000),
    goals: uniq([...goals, ...template.goals]).slice(0, 15),
    visit_tasks: uniq([...template.visit_tasks, ...tasks]).slice(0, 30),
    risks: joinText([text.risks.join("\n"), template.risks], 2000),
    medication_notes: joinText([text.medication_notes.join("\n"), template.medication_notes], 2000),
    review_date: addMonths(today, template.review_months),
  };
}
