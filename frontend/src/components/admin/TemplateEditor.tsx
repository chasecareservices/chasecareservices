"use client";

import { useState } from "react";
import { adminInput } from "@/components/admin/ui";
import { QUESTION_TYPES, newId, type Question, type QuestionType, type Section, PLAN_FIELDS, isPlanField } from "@/lib/assessments";

const small = "rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-40";
const danger = "rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50";

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Builds an assessment form: sections of questions. The result is sent with the page's
 * form as JSON in a hidden "sections" field; the server checks it again before saving.
 */
export function TemplateEditor({ initial }: { initial: Section[] }) {
  const [sections, setSections] = useState<Section[]>(initial);
  // Options are edited as text (one per line) and turned into a list when saving.
  const [optionText, setOptionText] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.flatMap((s) => s.questions).map((q) => [q.id, (q.options ?? []).join("\n")])),
  );

  const updateSection = (si: number, patch: Partial<Section>) => setSections((all) => all.map((s, i) => (i === si ? { ...s, ...patch } : s)));
  const updateQuestion = (si: number, qi: number, patch: Partial<Question>) =>
    updateSection(si, { questions: sections[si].questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)) });

  const payload = sections.map((s) => ({
    ...s,
    questions: s.questions.map((q) => {
      const options = (optionText[q.id] ?? "").split("\n").map((o) => o.trim()).filter(Boolean);
      const { options: _old, ...rest } = q;
      void _old;
      return q.type === "choice" || q.type === "multi" ? { ...rest, options } : rest;
    }),
  }));
  const questionCount = sections.reduce((n, s) => n + s.questions.length, 0);

  return (
    <div className="space-y-5">
      <input type="hidden" name="sections" value={JSON.stringify(payload)} />
      <p className="text-sm text-muted">
        {sections.length} sections · {questionCount} questions. Changes apply to assessments booked from now on; assessments already booked keep their questions.
      </p>

      {sections.map((s, si) => (
        <fieldset key={s.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
          <legend className="sr-only">Section {si + 1}</legend>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-sm font-semibold text-brand-900">
              Section {si + 1} title
              <input value={s.title} onChange={(e) => updateSection(si, { title: e.target.value })} maxLength={200} required className={adminInput} />
            </label>
            <div className="flex gap-1.5 pb-1">
              <button type="button" className={small} disabled={si === 0} onClick={() => setSections((all) => move(all, si, si - 1))} aria-label={`Move section ${si + 1} up`}>
                ↑
              </button>
              <button type="button" className={small} disabled={si === sections.length - 1} onClick={() => setSections((all) => move(all, si, si + 1))} aria-label={`Move section ${si + 1} down`}>
                ↓
              </button>
              <button
                type="button"
                className={danger}
                onClick={() => {
                  if (window.confirm(`Remove the section "${s.title || `Section ${si + 1}`}" and its ${s.questions.length} questions?`)) setSections((all) => all.filter((_, i) => i !== si));
                }}
              >
                Remove section
              </button>
            </div>
          </div>

          <ol className="mt-4 space-y-3">
            {s.questions.map((q, qi) => (
              <li key={q.id} className="rounded-xl bg-gray-50 p-3 ring-1 ring-gray-200">
                <div className="grid gap-3 md:grid-cols-[1fr_12rem]">
                  <label className="text-sm font-medium text-brand-900">
                    Question {qi + 1}
                    <input value={q.label} onChange={(e) => updateQuestion(si, qi, { label: e.target.value })} maxLength={300} required className={adminInput} />
                  </label>
                  <label className="text-sm font-medium text-brand-900">
                    Answer type
                    <select value={q.type} onChange={(e) => updateQuestion(si, qi, { type: e.target.value as QuestionType })} className={adminInput}>
                      {Object.entries(QUESTION_TYPES).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(q.type === "choice" || q.type === "multi") && (
                    <label className="text-sm font-medium text-brand-900 md:col-span-2">
                      Options (one per line)
                      <textarea
                        value={optionText[q.id] ?? ""}
                        onChange={(e) => setOptionText((o) => ({ ...o, [q.id]: e.target.value }))}
                        rows={Math.min(8, Math.max(3, (optionText[q.id] ?? "").split("\n").length + 1))}
                        className={adminInput}
                      />
                    </label>
                  )}
                  <label className="text-sm font-medium text-brand-900 md:col-span-2">
                    Copy the answer into the care plan
                    <select
                      value={q.plan ?? ""}
                      onChange={(e) => updateQuestion(si, qi, { plan: isPlanField(e.target.value) ? e.target.value : undefined })}
                      className={adminInput}
                    >
                      <option value="">No</option>
                      {Object.entries(PLAN_FIELDS).map(([value, label]) => (
                        <option key={value} value={value}>
                          Yes: {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-medium text-brand-900 md:col-span-2">
                    Hint for the nurse (optional)
                    <input value={q.help ?? ""} onChange={(e) => updateQuestion(si, qi, { help: e.target.value })} maxLength={300} className={adminInput} />
                  </label>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="mr-auto flex items-center gap-2 text-sm text-brand-900">
                    <input type="checkbox" checked={!!q.required} onChange={(e) => updateQuestion(si, qi, { required: e.target.checked })} className="h-4 w-4" />
                    Must be answered
                  </label>
                  <button type="button" className={small} disabled={qi === 0} onClick={() => updateSection(si, { questions: move(s.questions, qi, qi - 1) })} aria-label={`Move question ${qi + 1} up`}>
                    ↑
                  </button>
                  <button
                    type="button"
                    className={small}
                    disabled={qi === s.questions.length - 1}
                    onClick={() => updateSection(si, { questions: move(s.questions, qi, qi + 1) })}
                    aria-label={`Move question ${qi + 1} down`}
                  >
                    ↓
                  </button>
                  {si > 0 && (
                    <button
                      type="button"
                      className={small}
                      onClick={() =>
                        setSections((all) =>
                          all.map((x, i) => (i === si ? { ...x, questions: x.questions.filter((_, j) => j !== qi) } : i === si - 1 ? { ...x, questions: [...x.questions, q] } : x)),
                        )
                      }
                    >
                      To previous section
                    </button>
                  )}
                  <button type="button" className={danger} onClick={() => updateSection(si, { questions: s.questions.filter((_, i) => i !== qi) })}>
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => updateSection(si, { questions: [...s.questions, { id: newId("q"), label: "", type: "long" }] })}
            className="mt-3 rounded-full border-2 border-dashed border-brand-200 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          >
            + Add a question
          </button>
        </fieldset>
      ))}

      <button
        type="button"
        onClick={() => setSections((all) => [...all, { id: newId("s"), title: "", questions: [{ id: newId("q"), label: "", type: "long" }] }])}
        className="w-full rounded-2xl border-2 border-dashed border-brand-300 px-4 py-4 text-sm font-semibold text-brand-800 hover:bg-brand-50"
      >
        + Add a section
      </button>
    </div>
  );
}
