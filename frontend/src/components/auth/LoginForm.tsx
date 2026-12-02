"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthError, authButton, authInput, type AuthArea } from "@/components/admin/AuthCard";
import { createAuthBrowserClient } from "@/lib/supabase/browser-auth";

/** Only follow ?next= links inside this site's own staff, worker and learner areas. */
function safeNext(value: string | null, fallback: string) {
  return value && (value.startsWith("/admin") || value.startsWith("/portal") || value.startsWith("/learn")) && !value.startsWith("//") ? value : fallback;
}

export function LoginForm({ home = "/admin", area = "staff" }: { home?: string; area?: AuthArea }) {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(
    params.get("error") === "inactive"
      ? "This account has been deactivated."
      : params.get("error") === "idle"
        ? "You were signed out because the dashboard wasn't used for a while. Please sign in again."
        : null,
  );
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await createAuthBrowserClient().auth.signInWithPassword({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    if (error) {
      setPending(false);
      setError(error.message.includes("Invalid login") ? "That email and password don't match. Please try again." : error.message);
      return;
    }
    router.replace(safeNext(params.get("next"), home));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <label className="block text-sm font-semibold text-brand-900">
        Email address
        <input name="email" type="email" required autoComplete="username" inputMode="email" placeholder="you@example.com" className={authInput} />
      </label>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="password" className="text-sm font-semibold text-brand-900">
            Password
          </label>
          <Link href={`/admin/forgot-password?area=${area}`} className="text-sm font-semibold text-brand-700 underline-offset-2 hover:underline">
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            aria-describedby={capsLock ? "caps-lock" : undefined}
            onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
            onBlur={() => setCapsLock(false)}
            className={`${authInput} pr-20`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-pressed={showPassword}
            aria-controls="password"
            className="absolute right-2 top-1/2 mt-[3px] min-h-9 -translate-y-1/2 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          >
            {showPassword ? "Hide" : "Show"}
            <span className="sr-only"> password</span>
          </button>
        </div>
        {capsLock && (
          <p id="caps-lock" className="mt-1.5 text-sm font-medium text-amber-800">
            Caps Lock is on.
          </p>
        )}
      </div>
      <AuthError message={error} />
      <button type="submit" disabled={pending} className={authButton}>
        {pending && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
