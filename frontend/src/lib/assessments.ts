/**
 * Care assessments: the shape of a form (sections of questions), checking a form built
 * in the dashboard, cleaning a nurse's answers and finding unanswered required questions.
 * Plain functions, unit tested; the database checks the same rules (valid_form_sections).
 */

export const QUESTION_TYPES = {
  short: "Short answer",
  long: "Long answer",
  yesno: "Yes / No",
  choice: "Choose one",
  multi: "Tick all that apply",
  date: "Date",
  number: "Number",
  scale: "Score 1–5",
} as const;
export type QuestionType = keyof typeof QUESTION_TYPES;

/** Care plan parts an answer can be copied into. */
export const PLAN_FIELDS = {
  about_me: "About me",
  goals: "Goals",
  visit_tasks: "Each visit (tasks)",
  risks: "Risks and how to manage them",
  medication_notes: "Medication",
} as const;
export type PlanField = keyof typeof PLAN_FIELDS;
export const isPlanField = (v: unknown): v is PlanField => typeof v === "string" && v in PLAN_FIELDS;

export type Question = { id: string; label: string; type: QuestionType; options?: string[]; required?: boolean; help?: string; plan?: PlanField };
export type Section = { id: string; title: string; questions: Question[] };
export type Answer = string | string[];
export type Answers = Record<string, Answer>;

export const SERVICES = {
  elderly: "Elderly Care",
  autism: "Autism Support",
  disability: "Disability Support",
  respite: "Respite & Short Stays",
  general: "General",
} as const;
export type ServiceKey = keyof typeof SERVICES;
export const isService = (v: unknown): v is ServiceKey => typeof v === "string" && v in SERVICES;

export const ASSESSMENT_STATUS = {
  booked: "Booked",
  in_progress: "In progress",
  submitted: "To review",
  approved: "Approved",
  cancelled: "Cancelled",
} as const;
export type AssessmentStatus = keyof typeof ASSESSMENT_STATUS;

const ID_RE = /^[a-z0-9_]{1,40}$/;
const MAX_TEXT = 5000;

/** A new id for a section or question, e.g. "q_k3j9x2ab". */
export function newId(prefix: "s" | "q"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;
}

/**
 * Checks and tidies a form from the template builder. Returns the cleaned sections, or
 * a message saying what to fix (in words the office understands).
 */
export function validateSections(input: unknown): { sections: Section[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "The form could not be read. Please try again." };
  if (!input.length) return { error: "Add at least one section." };
  if (input.length > 40) return { error: "A form can have up to 40 sections." };
  const ids = new Set<string>();
  const sections: Section[] = [];
  for (const [si, raw] of input.entries()) {
    const s = raw as Partial<Section>;
    const title = String(s?.title ?? "").trim();
    if (!title) return { error: `Section ${si + 1} needs a title.` };
    if (title.length > 200) return { error: `The title of section ${si + 1} is too long (200 characters at most).` };
    const sid = String(s?.id ?? "");
    if (!ID_RE.test(sid) || ids.has(sid)) return { error: "The form could not be read. Please reload the page." };
    ids.add(sid);
    if (!Array.isArray(s.questions)) return { error: "The form could not be read. Please reload the page." };
    if (s.questions.length > 60) return { error: `"${title}" has more than 60 questions. Split it into two sections.` };
    const questions: Question[] = [];
    for (const [qi, rq] of s.questions.entries()) {
      const q = rq as Partial<Question>;
      const label = String(q?.label ?? "").trim();
      const where = `"${title}", question ${qi + 1}`;
      if (!label) return { error: `${where} needs some text.` };
      if (label.length > 300) return { error: `${where} is too long (300 characters at most).` };
      const qid = String(q?.id ?? "");
      if (!ID_RE.test(qid) || ids.has(qid)) return { error: "The form could not be read. Please reload the page." };
      ids.add(qid);
      const type = q.type as QuestionType;
      if (!(type in QUESTION_TYPES)) return { error: `${where} has an unknown answer type.` };
      const help = String(q.help ?? "").trim();
      if (help.length > 300) return { error: `The hint for ${where} is too long (300 characters at most).` };
      const clean: Question = { id: qid, label, type };
      if (type === "choice" || type === "multi") {
        const options = [...new Set((Array.isArray(q.options) ? q.options : []).map((o) => String(o).trim()).filter(Boolean))];
        if (!options.length) return { error: `${where} needs at least one option to choose from.` };
        if (options.length > 30) return { error: `${where} has more than 30 options.` };
        if (options.some((o) => o.length > 150)) return { error: `An option in ${where} is too long (150 characters at most).` };
        clean.options = options;
      }
      if (q.required) clean.required = true;
      if (help) clean.help = help;
      if (isPlanField(q.plan)) clean.plan = q.plan;
      questions.push(clean);
    }
    sections.push({ id: sid, title, questions });
  }
  return { sections };
}

/** Reads sections stored in the database (already checked there). */
export function toSections(value: unknown): Section[] {
  return Array.isArray(value) ? (value as Section[]) : [];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Keeps only valid answers to the form's own questions. */
export function cleanAnswers(sections: Section[], raw: unknown): Answers {
  const input = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Answers = {};
  for (const q of sections.flatMap((s) => s.questions)) {
    const v = input[q.id];
    if (v == null) continue;
    switch (q.type) {
      case "multi": {
        const picked = (Array.isArray(v) ? v : []).map(String).filter((o) => q.options?.includes(o));
        if (picked.length) out[q.id] = [...new Set(picked)];
        break;
      }
      case "choice":
        if (q.options?.includes(String(v))) out[q.id] = String(v);
        break;
      case "yesno":
        if (v === "yes" || v === "no") out[q.id] = v;
        break;
      case "scale":
        if (["1", "2", "3", "4", "5"].includes(String(v))) out[q.id] = String(v);
        break;
      case "date":
        if (DATE_RE.test(String(v))) out[q.id] = String(v);
        break;
      case "number": {
        const n = String(v).trim();
        if (n && Number.isFinite(Number(n)) && n.length <= 20) out[q.id] = n;
        break;
      }
      default: {
        const text = String(v).slice(0, MAX_TEXT);
        if (text.trim()) out[q.id] = text;
      }
    }
  }
  return out;
}

const answered = (a: Answer | undefined) => (Array.isArray(a) ? a.length > 0 : !!a && a.trim() !== "");

/** Required questions that have no answer yet, in form order. */
export function missingRequired(sections: Section[], answers: Answers): { section: Section; question: Question }[] {
  return sections.flatMap((section) => section.questions.filter((q) => q.required && !answered(answers[q.id])).map((question) => ({ section, question })));
}

/** How far the form is filled in: answered questions out of all questions. */
export function progress(sections: Section[], answers: Answers): { answered: number; total: number } {
  const all = sections.flatMap((s) => s.questions);
  return { answered: all.filter((q) => answered(answers[q.id])).length, total: all.length };
}

/** An answer as words, for the review page and printouts. */
export function answerText(q: Question, a: Answer | undefined): string {
  if (!answered(a)) return "";
  if (Array.isArray(a)) return a.join(", ");
  if (q.type === "yesno") return a === "yes" ? "Yes" : "No";
  if (q.type === "scale") return `${a} out of 5`;
  if (q.type === "date") return new Date(`${a}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return typeof a === "string" ? a : "";
}
