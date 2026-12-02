import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/LogoMark";

/** Who the sign-in screen is for. Each gets its own photo and short welcome. */
export type AuthArea = "staff" | "worker" | "family" | "learner" | "account";

type AreaInfo = {
  name: string;
  login: string;
  image: string;
  focus: string;
  headline: string;
  points: string[];
};

export const AUTH_AREAS: Record<AuthArea, AreaInfo> = {
  staff: {
    name: "Staff dashboard",
    login: "/admin/login",
    image: "/images/pexels/office-headset-desk.jpg",
    focus: "45% 30%",
    headline: "Run Chase Care from one place",
    points: ["Enquiries, clients and care plans", "Visit schedule, daily logs and incidents", "Recruitment, Academy and website content"],
  },
  worker: {
    name: "Care worker portal",
    login: "/portal/login",
    image: "/images/hero/slide-2-home-care.jpg",
    focus: "55% 30%",
    headline: "Everything you need for today's visits",
    points: ["See your visits and check in when you arrive", "Write your daily log in a few minutes", "Wellbeing support whenever you need it"],
  },
  family: {
    name: "Family portal",
    login: "/family/login",
    image: "/images/home/home-diaspora.jpg",
    focus: "50% 30%",
    headline: "Stay close to your loved one's care",
    points: ["Booked visits for the next two weeks", "Daily logs from their caregiver", "Their care plan and a direct line to the office"],
  },
  learner: {
    name: "ChaseCare Academy",
    login: "/learn/login",
    image: "/images/pexels/academy-classroom.jpg",
    focus: "50% 40%",
    headline: "Learn at your own pace",
    points: ["Video lessons with transcripts and practice questions", "Assessments and practical sign-off", "Certificates you can download and share"],
  },
  account: {
    name: "Chase Care account",
    login: "/admin/login",
    image: "/images/pexels/nurse-portrait-wide.jpg",
    focus: "50% 30%",
    headline: "Quality care. Compassionate support. Empowered lives.",
    points: ["One secure account for Chase Care", "Your details protected under Ghana's Data Protection Act", "Help from the office whenever you need it"],
  },
};

/** The other places people sign in, shown under the form. */
const SIGN_IN_LINKS: { area: AuthArea; label: string }[] = [
  { area: "worker", label: "Care workers" },
  { area: "family", label: "Families" },
  { area: "learner", label: "Academy learners" },
  { area: "staff", label: "Staff" },
];

const AREA_BY_SUBTITLE: Record<string, AuthArea> = {
  "Staff dashboard": "staff",
  "Care worker portal": "worker",
  "Family portal": "family",
  "ChaseCare Academy": "learner",
};

function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className={`font-display text-xl font-bold tracking-[0.18em] ${light ? "text-white" : "text-brand-800"}`}>
      C<span className="text-accent-500">H</span>A<span className="text-accent-500">S</span>E
    </span>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-accent-400" aria-hidden="true">
      <circle cx="10" cy="10" r="9" fill="currentColor" opacity=".2" />
      <path d="m6 10.2 2.6 2.6L14 7.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The sign-in, password and two-step screens. Wide screens: a branded photo panel
 * beside the form. Phones: a short branded header above the form.
 */
export function AuthCard({
  title,
  intro,
  children,
  area,
  subtitle,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  area?: AuthArea;
  /** Older name for `area`, kept so existing screens still work. */
  subtitle?: string;
}) {
  const key: AuthArea = area ?? (subtitle ? AREA_BY_SUBTITLE[subtitle] : undefined) ?? "staff";
  const info = AUTH_AREAS[key];

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Brand panel: a short header on phones, the full left half on wide screens. */}
      <section aria-label={`${info.name}, Chase Care Services`} className="relative isolate overflow-hidden bg-brand-950 text-white lg:min-h-screen">
        <Image src={info.image} alt="" fill priority sizes="(min-width: 1024px) 55vw, 100vw" className="-z-20 object-cover" style={{ objectPosition: info.focus }} />
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-brand-950/95 via-brand-900/85 to-brand-800/60" aria-hidden="true" />
        <div aria-hidden="true" className="absolute -right-24 -top-24 -z-10 h-72 w-72 rounded-full bg-accent-500/20 blur-3xl" />

        <div className="flex h-full flex-col px-6 py-6 sm:px-10 lg:px-14 lg:py-12">
          <Link href="/" className="inline-flex w-fit items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            <span className="rounded-xl bg-white/95 p-1.5 shadow-sm">
              <LogoMark className="h-8 w-auto" />
            </span>
            <span>
              <Wordmark light />
              <span className="block text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-white/75">{info.name}</span>
            </span>
          </Link>

          <div className="hidden flex-1 flex-col justify-center py-12 lg:flex">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent-400">Chase Care Services</p>
            <p className="mt-3 max-w-lg text-4xl font-bold leading-tight tracking-tight xl:text-5xl">{info.headline}</p>
            <ul className="mt-8 max-w-md space-y-4 text-lg text-white/90">
              {info.points.map((p) => (
                <li key={p} className="flex gap-3">
                  <Check />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="hidden items-center gap-2 text-sm text-white/70 lg:flex">
            <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true" fill="currentColor">
              <path d="M10 1.5 3 4.3v5c0 4.4 3 8 7 9.2 4-1.2 7-4.8 7-9.2v-5L10 1.5Zm-1 12-3.2-3.2 1.4-1.4L9 10.7l3.8-3.8 1.4 1.4L9 13.5Z" />
            </svg>
            Secure sign-in. Personal information is protected under Ghana&apos;s Data Protection Act, 2012 (Act 843).
          </p>
        </div>
      </section>

      {/* The form. */}
      <div className="flex min-h-[calc(100vh-5.5rem)] flex-col px-5 py-6 sm:px-10 lg:min-h-screen lg:px-16 lg:py-10">
        <div className="flex justify-end">
          <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900">
            <span aria-hidden="true">←</span> Back to the website
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <h1 className="text-3xl font-bold tracking-tight text-brand-900">{title}</h1>
          {intro && <div className="mt-2 text-base text-muted">{intro}</div>}
          <div className="mt-8">{children}</div>

          <nav aria-label="Other sign-in pages" className="mt-10 border-t border-brand-100 pt-6">
            <p className="text-sm text-muted">Signing in somewhere else?</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {SIGN_IN_LINKS.filter((l) => l.area !== key).map((l) => (
                <li key={l.area}>
                  <Link
                    href={AUTH_AREAS[l.area].login}
                    className="inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <footer className="mx-auto flex w-full max-w-md flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted">
          <span>
            Need help?{" "}
            <Link href="/contact" className="font-semibold text-brand-700 underline underline-offset-2">
              Contact the office
            </Link>
          </span>
          <span className="flex gap-3">
            <Link href="/privacy-policy" className="hover:text-brand-800 hover:underline">
              Privacy
            </Link>
            <Link href="/terms-of-service" className="hover:text-brand-800 hover:underline">
              Terms
            </Link>
          </span>
        </footer>
      </div>
    </main>
  );
}

export const authInput =
  "mt-1.5 block w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-base text-ink shadow-sm transition-colors placeholder:text-gray-400 hover:border-brand-300 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100";

export const authButton =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-800 px-6 font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-wait disabled:opacity-70";

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true">
        <path d="M10 1.7a8.3 8.3 0 1 0 0 16.6 8.3 8.3 0 0 0 0-16.6Zm.9 12.5H9.1v-1.8h1.8v1.8Zm0-3.6H9.1V5.8h1.8v4.8Z" />
      </svg>
      <span>{message}</span>
    </p>
  );
}
