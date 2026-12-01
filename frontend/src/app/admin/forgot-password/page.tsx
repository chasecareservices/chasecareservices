"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AUTH_AREAS, AuthCard, AuthError, authButton, authInput, type AuthArea } from "@/components/admin/AuthCard";
import { createAuthBrowserClient } from "@/lib/supabase/browser-auth";

const isArea = (v: string | null): v is AuthArea => !!v && v in AUTH_AREAS;

function ForgotPassword() {
  const params = useSearchParams();
  const area: AuthArea = isArea(params.get("area")) ? (params.get("area") as AuthArea) : "staff";
  const back = AUTH_AREAS[area].login;
  const [sent, setSent] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    const { error } = await createAuthBrowserClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/admin/set-password`,
    });
    setPending(false);
    // Same message whether or not the email exists, so accounts can't be discovered.
    if (error && !/not.*found/i.test(error.message)) setError("We couldn't send the email just now. Please try again in a minute.");
    else setSent(email);
  }

  return (
    <AuthCard
      area={area}
      title={sent ? "Check your email" : "Reset your password"}
      intro={sent ? undefined : "Enter the email address you sign in with. We'll email you a link to choose a new password."}
    >
      {sent ? (
        <div role="status" className="space-y-5">
          <div className="rounded-2xl bg-brand-50 p-5 ring-1 ring-brand-100">
            <p>
              If <strong className="break-all">{sent}</strong> has a Chase Care account, we&apos;ve sent it a link to choose a new password.
            </p>
            <p className="mt-2 text-sm text-muted">The link works once and expires in one hour. Check your spam or junk folder if it hasn&apos;t arrived in a few minutes.</p>
          </div>
          <Link href={back} className={authButton}>
            Back to sign in
          </Link>
          <button type="button" onClick={() => setSent(null)} className="w-full text-center text-sm font-semibold text-brand-700 underline-offset-2 hover:underline">
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5">
          <label className="block text-sm font-semibold text-brand-900">
            Email address
            <input name="email" type="email" required autoComplete="username" inputMode="email" placeholder="you@example.com" className={authInput} />
          </label>
          <AuthError message={error} />
          <button type="submit" disabled={pending} className={authButton}>
            {pending && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {pending ? "Sending…" : "Send reset link"}
          </button>
          <p className="text-center text-sm">
            <Link href={back} className="font-semibold text-brand-700 underline-offset-2 hover:underline">
              <span aria-hidden="true">← </span>Back to sign in
            </Link>
          </p>
        </form>
      )}
    </AuthCard>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPassword />
    </Suspense>
  );
}
