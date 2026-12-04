import Link from "next/link";
import { A11yMenu } from "@/components/A11yMenu";
import { PendingButton } from "@/components/feedback/PendingButton";
import { LogoMark } from "@/components/LogoMark";
import { phoneDigits } from "@/lib/format";

/**
 * The app bar for the installed apps (care worker and family): logo and app name on the left,
 * call the office, accessibility and the account menu on the right. Fits a 320px phone.
 */
export function AppHeader({
  home,
  appName,
  personName,
  phone,
  signOut,
  width = "max-w-xl",
}: {
  home: string;
  appName: string;
  personName: string;
  phone: string | null;
  signOut: () => Promise<void>;
  width?: string;
}) {
  const initials = personName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <header className="sticky top-0 z-30 border-b border-brand-100 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className={`mx-auto flex ${width} items-center justify-between gap-2 px-3 py-2 sm:px-4`}>
        <Link href={home} className="flex min-w-0 items-center gap-2.5 rounded-lg py-1" aria-label={`${appName} home`}>
          <LogoMark className="h-9 w-auto shrink-0" />
          <span className="min-w-0">
            <span className="block font-display text-lg font-bold leading-none tracking-[0.18em] text-brand-800">
              C<span className="text-accent-600">H</span>A<span className="text-accent-600">S</span>E
            </span>
            <span className="block truncate text-[0.62rem] font-semibold uppercase tracking-wider text-muted">{appName}</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          {phone && (
            <a
              href={`tel:${phoneDigits(phone)}`}
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand-800 px-3.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" />
              </svg>
              <span>
                Call<span className="hidden min-[380px]:inline"> office</span>
              </span>
            </a>
          )}
          <A11yMenu inHeader />
          <details className="group relative">
            <summary
              className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full [&::-webkit-details-marker]:hidden"
              aria-label="Account"
            >
              <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-100 text-sm font-bold text-brand-900 ring-2 ring-white group-open:ring-brand-300">
                {initials || "•"}
              </span>
            </summary>
            <div className="absolute right-0 top-12 z-40 w-60 rounded-2xl bg-white p-2 text-sm shadow-xl ring-1 ring-brand-100">
              <p className="px-3 py-2">
                <span className="block text-xs text-muted">Signed in as</span>
                <span className="block truncate font-semibold text-brand-900">{personName}</span>
              </p>
              <Link href="/app" className="flex min-h-11 items-center rounded-xl px-3 font-semibold text-brand-800 hover:bg-brand-50">
                About this app
              </Link>
              <Link href="/contact" className="flex min-h-11 items-center rounded-xl px-3 font-semibold text-brand-800 hover:bg-brand-50">
                Contact the office
              </Link>
              <form action={signOut}>
                <PendingButton pendingLabel="Signing out…" className="flex min-h-11 w-full items-center rounded-xl px-3 text-left font-semibold text-red-800 hover:bg-red-50">
                  Sign out
                </PendingButton>
              </form>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
