"use client";

import { useState, useTransition } from "react";
import { SignaturePad } from "@/components/assessments/SignaturePad";

type Sign = (id: string, name: string, signature: string, agreed: boolean) => Promise<{ error: string } | undefined>;

/** Type your name, sign with a finger, tick to agree, then sign. */
export function AgreementSign({ id, defaultName, sign }: { id: string; defaultName: string; sign: Sign }) {
  const [name, setName] = useState(defaultName.replace(/\s*\(.*\)$/, ""));
  const [signature, setSignature] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="mt-6 space-y-5 rounded-2xl bg-white p-5 ring-1 ring-brand-100 print:hidden">
      <h2 className="text-xl font-bold text-brand-900">Sign the agreement</h2>
      <p className="text-sm text-muted">If anything is unclear, call or WhatsApp the office before you sign.</p>
      <label className="block font-semibold text-brand-900">
        Your full name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          autoComplete="name"
          className="mt-1 block w-full rounded-xl border border-gray-300 px-3 py-2.5 text-base font-normal focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
        />
      </label>
      <SignaturePad label="Your signature" onChange={setSignature} />
      <label className="flex items-start gap-3 text-ink">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 h-5 w-5" />
        <span>I have read this agreement and I agree to it.</span>
      </label>
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          if (name.trim().length < 2) return setError("Type your full name.");
          if (!signature) return setError("Please sign in the box.");
          if (!agreed) return setError("Tick the box to say you have read and agree to the agreement.");
          start(async () => {
            try {
              const r = await sign(id, name, signature, agreed);
              if (r?.error) setError(r.error);
            } catch {
              setError("Not signed. Check your connection and try again.");
            }
          });
        }}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-6 font-semibold text-white hover:bg-brand-700 disabled:opacity-70"
      >
        {pending ? "Signing…" : "Sign the agreement"}
      </button>
    </section>
  );
}
