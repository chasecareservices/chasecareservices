"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { SignaturePad } from "./SignaturePad";
import { QUESTION_TYPES, missingRequired, progress, type Answer, type Answers, type Question, type Section } from "@/lib/assessments";

type SaveDraft = (id: string, answers: Answers) => Promise<{ savedAt: string } | { error: string }>;
type Submit = (id: string, answers: Answers, nurse: string, familyName: string, family: string, assessorName?: string) => Promise<{ error: string } | undefined>;

const field = "mt-1 block w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200";
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Accra" });

function QuestionInput({ q, value, onChange, disabled }: { q: Question; value: Answer | undefined; onChange: (v: Answer | undefined) => void; disabled: boolean }) {
  const text = typeof value === "string" ? value : "";
  const pill = (active: boolean) =>
    `inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ring-1 ${active ? "bg-brand-800 text-white ring-brand-800" : "bg-white text-brand-900 ring-gray-300 hover:bg-brand-50"}`;
  switch (q.type) {
    case "long":
      return <textarea className={field} rows={4} maxLength={5000} value={text} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
    case "date":
      return <input type="date" className={field} value={text} disabled={disabled} onChange={(e) => onChange(e.target.value || undefined)} />;
    case "number":
      return <input type="number" inputMode="decimal" className={field} value={text} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
    case "yesno":
    case "scale":
    case "choice": {
      const options = q.type === "yesno" ? [["yes", "Yes"], ["no", "No"]] : q.type === "scale" ? ["1", "2", "3", "4", "5"].map((n) => [n, n]) : (q.options ?? []).map((o) => [o, o]);
      return (
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
          {options.map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={text === v} disabled={disabled} className={pill(text === v)} onClick={() => onChange(text === v ? undefined : v)}>
              {l}
            </button>
          ))}
          {q.type === "scale" && <span className="self-center text-sm text-muted">1 = low, 5 = high</span>}
        </div>
      );
    }
    case "multi": {
      const picked = Array.isArray(value) ? value : [];
      return (
        <div className="mt-2 flex flex-wrap gap-2">
          {(q.options ?? []).map((o) => {
            const on = picked.includes(o);
            return (
              <button key={o} type="button" aria-pressed={on} disabled={disabled} className={pill(on)} onClick={() => onChange(on ? picked.filter((p) => p !== o) : [...picked, o])}>
                {on ? "✓ " : ""}
                {o}
              </button>
            );
          })}
        </div>
      );
    }
    default:
      return <input className={field} maxLength={5000} value={text} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
  }
}

/**
 * The assessment form, section by section.
 * - preview: as the nurse will see it, nothing saved.
 * - office: answers go into a hidden "answers" field of the surrounding form.
 * - nurse: saves itself as she goes (and keeps a copy on the phone if offline), then signatures and send.
 */
export function AssessmentForm({
  sections,
  initialAnswers,
  mode,
  assessmentId,
  updatedAt,
  saveDraft,
  submit,
  askName = false,
}: {
  sections: Section[];
  initialAnswers: Answers;
  mode: "preview" | "office" | "nurse";
  assessmentId?: string;
  updatedAt?: string;
  saveDraft?: SaveDraft;
  submit?: Submit;
  /** Opened from a link (no sign-in): the assessor types their name before sending. */
  askName?: boolean;
}) {
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "saved" | "offline" | "error"; text?: string }>({ kind: "idle" });
  const [nurseSig, setNurseSig] = useState("");
  const [familySig, setFamilySig] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [assessorName, setAssessorName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showMissing, setShowMissing] = useState(false);
  const [sending, startSend] = useTransition();
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storeKey = assessmentId ? `ccs-assessment-${assessmentId}` : "";

  // A copy kept on the phone wins if it is newer than what the server has (e.g. signal dropped).
  useEffect(() => {
    if (mode !== "nurse" || !storeKey) return;
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as { at: string; answers: Answers };
      if (!updatedAt || saved.at > updatedAt) {
        setAnswers(saved.answers);
        dirty.current = true;
        setStatus({ kind: "offline", text: "Restored from this phone. Saving…" });
      } else localStorage.removeItem(storeKey);
    } catch {
      /* storage unavailable */
    }
  }, [mode, storeKey, updatedAt]);

  const flush = useCallback(async (): Promise<boolean> => {
    if (mode !== "nurse" || !saveDraft || !assessmentId || !dirty.current) return true;
    dirty.current = false;
    setStatus({ kind: "saving" });
    try {
      const r = await saveDraft(assessmentId, answers);
      if ("error" in r) {
        dirty.current = true;
        setStatus({ kind: "error", text: r.error });
        return false;
      }
      try {
        localStorage.removeItem(storeKey);
      } catch {
        /* ignore */
      }
      setStatus({ kind: "saved", text: `Saved ${timeOf(r.savedAt)}` });
      return true;
    } catch {
      dirty.current = true;
      setStatus({ kind: "offline", text: "No connection. Kept on this phone; will save when you're back online." });
      return false;
    }
  }, [mode, saveDraft, assessmentId, answers, storeKey]);

  useEffect(() => {
    if (mode !== "nurse" || !dirty.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 1500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [answers, mode, flush]);

  useEffect(() => {
    if (mode !== "nurse") return;
    const retry = () => void flush();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [mode, flush]);

  const setAnswer = (id: string, v: Answer | undefined) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (v === undefined || (Array.isArray(v) && !v.length)) delete next[id];
      else next[id] = v;
      if (mode === "nurse" && storeKey) {
        try {
          localStorage.setItem(storeKey, JSON.stringify({ at: new Date().toISOString(), answers: next }));
        } catch {
          /* ignore */
        }
      }
      return next;
    });
    dirty.current = true;
  };

  const { answered, total } = progress(sections, answers);
  const missing = missingRequired(sections, answers);
  const missingIds = new Set(missing.map((m) => m.question.id));
  const disabled = mode === "preview" ? false : sending;

  return (
    <div>
      {mode === "office" && <input type="hidden" name="answers" value={JSON.stringify(answers)} />}
      <div className="sticky top-0 z-10 -mx-1 mb-4 rounded-xl bg-white/95 px-3 py-2 shadow-sm ring-1 ring-brand-100 backdrop-blur">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold text-brand-900">
            {answered} of {total} answered
          </span>
          {mode === "nurse" && (
            <span role="status" className={status.kind === "error" || status.kind === "offline" ? "text-amber-800" : "text-muted"}>
              {status.kind === "saving" ? "Saving…" : status.text ?? "Saves as you go"}
            </span>
          )}
          {mode === "preview" && <span className="text-muted">Preview: nothing is saved</span>}
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-brand-100">
          <div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${total ? (answered / total) * 100 : 0}%` }} />
        </div>
      </div>

      <div className="space-y-6">
        {sections.map((s, si) => (
          <fieldset key={s.id} className="rounded-2xl bg-white p-4 ring-1 ring-brand-100 sm:p-5">
            <legend className="sr-only">{s.title}</legend>
            <h2 className="text-lg font-bold text-brand-900">
              {si + 1}. {s.title}
            </h2>
            <div className="mt-3 space-y-5">
              {s.questions.map((q) => {
                const flagged = showMissing && missingIds.has(q.id);
                return (
                  <div key={q.id} id={`q-${q.id}`} className={flagged ? "rounded-xl bg-amber-50 p-2 ring-2 ring-amber-400" : ""}>
                    <label className="block font-medium text-ink">
                      {q.label}
                      {q.required && <span className="ml-1 text-red-700" aria-label="must be answered">*</span>}
                      {q.help && <span className="mt-0.5 block text-sm font-normal text-muted">{q.help}</span>}
                      {(q.type === "short" || q.type === "long" || q.type === "date" || q.type === "number") && (
                        <QuestionInput q={q} value={answers[q.id]} onChange={(v) => setAnswer(q.id, v)} disabled={disabled} />
                      )}
                    </label>
                    {!(q.type === "short" || q.type === "long" || q.type === "date" || q.type === "number") && (
                      <QuestionInput q={q} value={answers[q.id]} onChange={(v) => setAnswer(q.id, v)} disabled={disabled} />
                    )}
                    {mode === "preview" && <span className="mt-1 block text-xs text-muted">{QUESTION_TYPES[q.type]}</span>}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>

      {mode === "nurse" && submit && assessmentId && (
        <section className="mt-6 space-y-5 rounded-2xl bg-white p-4 ring-1 ring-brand-100 sm:p-5">
          <h2 className="text-lg font-bold text-brand-900">Sign and send to the office</h2>
          {missing.length > 0 && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
              {missing.length} question{missing.length === 1 ? "" : "s"} marked * still need an answer.{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => {
                  setShowMissing(true);
                  document.getElementById(`q-${missing[0].question.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
              >
                Show me
              </button>
            </p>
          )}
          {askName && (
            <label className="block font-semibold text-brand-900">
              Your full name
              <input className={field} maxLength={120} autoComplete="name" value={assessorName} onChange={(e) => setAssessorName(e.target.value)} />
            </label>
          )}
          <SignaturePad label={askName ? "Your signature" : "Nurse's signature"} onChange={setNurseSig} />
          <div>
            <label className="block font-semibold text-brand-900">
              Family member&apos;s name <span className="font-normal text-muted">(if they sign)</span>
              <input className={field} maxLength={120} value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
            </label>
          </div>
          <SignaturePad label="Family member's signature" onChange={setFamilySig} />
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={sending}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-6 font-semibold text-white hover:bg-brand-700 disabled:opacity-70"
            onClick={() => {
              setError(null);
              if (missing.length) {
                setShowMissing(true);
                setError(`Please answer: ${missing[0].question.label}`);
                document.getElementById(`q-${missing[0].question.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                return;
              }
              if (askName && assessorName.trim().length < 2) return setError("Please enter your full name.");
              if (!nurseSig) return setError(askName ? "Please sign in your box." : "Please sign in the nurse's box.");
              if (familySig && !familyName.trim()) return setError("Enter the name of the family member who signed.");
              startSend(async () => {
                try {
                  const r = await submit(assessmentId, answers, nurseSig, familyName, familySig, askName ? assessorName : undefined);
                  if (r?.error) setError(r.error);
                  else
                    try {
                      localStorage.removeItem(storeKey);
                    } catch {
                      /* ignore */
                    }
                } catch {
                  setError("Not sent. Check your connection and try again. Your answers are kept on this phone.");
                }
              });
            }}
          >
            {sending ? "Sending…" : "Send to the office"}
          </button>
        </section>
      )}
    </div>
  );
}
