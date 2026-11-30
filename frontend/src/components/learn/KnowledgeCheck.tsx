"use client";

import { useState } from "react";

export type CheckQuestion = {
  id: string;
  scenario: string | null;
  question: string;
  options: string[];
  correct_option: number;
  explanation: string | null;
};

/**
 * Practice questions at the end of a lesson. Learners pick an answer and see straight
 * away whether it's right and why. Nothing is marked or saved.
 */
export function KnowledgeCheck({ questions }: { questions: CheckQuestion[] }) {
  const [picked, setPicked] = useState<Record<string, number>>({});
  if (!questions.length) return null;
  const answered = Object.keys(picked).length;
  const right = questions.filter((q) => picked[q.id] === q.correct_option).length;

  return (
    <section aria-labelledby="check-h" className="mt-10 rounded-3xl bg-brand-50 p-5 sm:p-6">
      <h2 id="check-h" className="text-2xl font-bold text-brand-900">
        Check your understanding
      </h2>
      <p className="mt-1 text-sm text-muted">Practice only: this isn&apos;t marked. Choose an answer to see if you&apos;re right, and why.</p>
      <ol className="mt-5 space-y-5">
        {questions.map((q, i) => {
          const choice = picked[q.id];
          const done = choice !== undefined;
          const correct = choice === q.correct_option;
          return (
            <li key={q.id} className="rounded-2xl bg-white p-5 ring-1 ring-brand-100">
              <fieldset disabled={done}>
                <legend className="w-full font-semibold text-brand-900">
                  {q.scenario && (
                    <span className="mb-3 block rounded-xl border-l-4 border-accent-500 bg-accent-50 p-3 text-sm font-normal leading-relaxed text-ink">
                      <span className="block text-xs font-bold uppercase tracking-wide text-accent-700">Care scenario</span>
                      {q.scenario}
                    </span>
                  )}
                  {i + 1}. {q.question}
                </legend>
                <div className="mt-3 space-y-2">
                  {q.options.map((o, k) => {
                    const state = !done ? "" : k === q.correct_option ? "border-green-600 bg-green-50" : k === choice ? "border-red-500 bg-red-50" : "opacity-70";
                    return (
                      <label key={k} className={`flex min-h-12 items-center gap-3 rounded-xl border-2 border-brand-100 px-4 py-2 ${done ? "" : "cursor-pointer hover:border-brand-300"} ${state}`}>
                        <input
                          type="radio"
                          name={`check-${q.id}`}
                          value={k}
                          checked={choice === k}
                          onChange={() => setPicked((p) => ({ ...p, [q.id]: k }))}
                          className="h-5 w-5 flex-none accent-brand-800"
                        />
                        <span>{o}</span>
                        {done && k === q.correct_option && <span className="ml-auto text-sm font-semibold text-green-800">Correct answer</span>}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              {done && (
                <div role="status" className={`mt-3 rounded-xl p-3 text-sm ${correct ? "bg-green-50 text-green-900" : "bg-amber-50 text-amber-950"}`}>
                  <strong>{correct ? "Well done, that's right." : "Not quite."}</strong> {q.explanation ?? (correct ? "" : `The correct answer is: ${q.options[q.correct_option]}.`)}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {answered === questions.length && (
        <p className="mt-4 font-semibold text-brand-900">
          You got {right} of {questions.length} right.{" "}
          {right === questions.length ? "Great work!" : "Have another look at the lesson for the ones you missed."}
          <button type="button" onClick={() => setPicked({})} className="ml-3 text-sm font-semibold text-brand-700 underline">
            Try again
          </button>
        </p>
      )}
    </section>
  );
}
