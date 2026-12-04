import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import QRCode from "qrcode";
import { ButtonLink, Section } from "@/components/ui";
import { siteUrl } from "@/lib/email/notify";

export const metadata: Metadata = {
  title: "Get the Chase Care apps",
  description:
    "Install the free Chase Care apps on your phone: My ChaseCare for care workers and ChaseCare Family for families. No app store needed, works on Android and iPhone.",
  alternates: { canonical: "/app" },
};

type AppInfo = {
  key: "worker" | "family";
  name: string;
  forWho: string;
  icon: string;
  screen: string;
  screenAlt: string;
  install: string;
  points: string[];
  noAccount: { text: string; href: string; label: string };
};

const APPS: AppInfo[] = [
  {
    key: "worker",
    name: "My ChaseCare",
    forWho: "For Chase Care care workers",
    icon: "/app-icons/icon-192.png",
    screen: "/app-screens/worker-today.jpg",
    screenAlt: "The My ChaseCare app showing today's visits and messages from the office",
    install: "/portal/login?install=1",
    points: [
      "Today's visits, with directions to each home",
      "Check in when you arrive",
      "Write the daily log in a few minutes",
      "Read each client's care plan",
      "Upload certificates and read policies",
      "Wellbeing support whenever you need it",
    ],
    noAccount: { text: "Not working with us yet?", href: "/join-our-team", label: "Join our team" },
  },
  {
    key: "family",
    name: "ChaseCare Family",
    forWho: "For families of the people we care for",
    icon: "/app-icons/family-icon-192.png",
    screen: "/app-screens/family-home.jpg",
    screenAlt: "The ChaseCare Family app showing news from the office and booked visits",
    install: "/family/login?install=1",
    points: [
      "Visits booked for the next two weeks",
      "Daily logs from the caregiver",
      "Your loved one's care plan",
      "Message the office directly",
      "Notifications when there's news",
      "Works from anywhere: Ghana or abroad",
    ],
    noAccount: { text: "Looking for care for a loved one?", href: "/contact", label: "Talk to us" },
  },
];

const FAQS: { q: string; a: string }[] = [
  { q: "Is it free?", a: "Yes. Both apps are free for Chase Care workers and families." },
  {
    q: "Do I need the Play Store or App Store?",
    a: "No. You install the app straight from our website. It then sits on your home screen and opens full screen, like any other app.",
  },
  { q: "How much space does it take?", a: "Very little, usually less than 1 MB, so it works well on phones that are short of storage." },
  {
    q: "How do I get an account?",
    a: "The Chase Care office sends you an invitation email when you join us as a care worker, or when a family member's care starts. Tap the button in that email to choose your password. Didn't get it? Ask the office to resend it.",
  },
  {
    q: "Is my information safe?",
    a: "Yes. Care information is never stored on the phone itself, every sign-in is protected, and we follow Ghana's Data Protection Act, 2012 (Act 843). If you lose your phone, call the office and we'll lock the account.",
  },
  { q: "How do I update the app?", a: "You don't need to. When we improve the app, you'll see “A new version is ready”. Tap Update now." },
];

function PhoneFrame({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="mx-auto w-[13.5rem] rounded-[2.4rem] bg-brand-950 p-2 shadow-2xl ring-1 ring-black/10 sm:w-[15rem]">
      <div className="overflow-hidden rounded-[1.9rem] bg-white">
        {/* Status bar with the camera, above the app screen */}
        <div aria-hidden="true" className="flex h-7 items-center justify-between px-5 text-[0.6rem] font-semibold text-brand-950">
          <span>9:41</span>
          <span className="h-4 w-16 rounded-full bg-brand-950" />
          <span className="flex gap-0.5">
            <span className="h-2 w-3 rounded-sm bg-brand-950" />
            <span className="h-2 w-1.5 rounded-sm bg-brand-950/60" />
          </span>
        </div>
        <Image src={src} alt={alt} width={1080} height={2340} sizes="240px" className="h-auto w-full" />
      </div>
    </div>
  );
}

function Steps({ title, icon, steps }: { title: string; icon: React.ReactNode; steps: React.ReactNode[] }) {
  return (
    <div className="rounded-3xl bg-white p-6 ring-1 ring-brand-100 sm:p-8">
      <h3 className="flex items-center gap-3 text-xl font-bold text-brand-900">
        {icon}
        {title}
      </h3>
      <ol className="mt-5 space-y-4">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-4">
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-500 font-bold text-brand-950">
              {i + 1}
            </span>
            <span className="pt-1">{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default async function GetTheAppPage() {
  const origin = await siteUrl();
  const qr = Object.fromEntries(
    await Promise.all(
      APPS.map(async (a) => [a.key, await QRCode.toString(`${origin}${a.install}`, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#2e0a4d", light: "#ffffff" } })] as const),
    ),
  ) as Record<AppInfo["key"], string>;

  return (
    <>
      <section className="relative isolate overflow-hidden bg-brand-900 text-white">
        <div aria-hidden="true" className="absolute -right-32 -top-32 -z-10 h-96 w-96 rounded-full bg-accent-500/25 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-40 -left-20 -z-10 h-96 w-96 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_1fr] lg:px-8">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-accent-400">Chase Care apps</p>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Chase Care in your pocket</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-brand-100">
              Two free apps for the Chase Care family: one for our care workers, one for the families we support. Install in seconds from this website, on Android or iPhone.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="#my-chasecare">I&apos;m a care worker</ButtonLink>
              <ButtonLink href="#chasecare-family" variant="light">
                I&apos;m a family member
              </ButtonLink>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-brand-100">
              <li>✓ Free</li>
              <li>✓ No app store needed</li>
              <li>✓ Less than 1 MB</li>
              <li>✓ Secure sign-in</li>
            </ul>
          </div>
          <div className="flex justify-center gap-4 sm:gap-6">
            <div className="translate-y-6">
              <PhoneFrame src="/app-screens/worker-today.jpg" alt="My ChaseCare, the care worker app" />
            </div>
            <div className="hidden min-[520px]:block">
              <PhoneFrame src="/app-screens/family-home.jpg" alt="ChaseCare Family, the family app" />
            </div>
          </div>
        </div>
      </section>

      <Section>
        <div className="grid gap-8 lg:grid-cols-2">
          {APPS.map((a) => (
            <article
              key={a.key}
              id={a.key === "worker" ? "my-chasecare" : "chasecare-family"}
              aria-labelledby={`${a.key}-name`}
              className="scroll-mt-28 flex flex-col rounded-3xl bg-brand-50 p-6 ring-1 ring-brand-100 sm:p-8"
            >
              <div className="flex items-center gap-4">
                <Image src={a.icon} alt="" width={72} height={72} className="h-16 w-16 rounded-[18px] shadow-md ring-1 ring-black/5 sm:h-18 sm:w-18" />
                <div>
                  <h2 id={`${a.key}-name`} className="text-2xl font-bold text-brand-900 sm:text-3xl">
                    {a.name}
                  </h2>
                  <p className="font-semibold text-accent-700">{a.forWho}</p>
                </div>
              </div>
              <div className="mt-6 grid flex-1 gap-6 sm:grid-cols-[1fr_auto]">
                <ul className="space-y-2.5">
                  {a.points.map((p) => (
                    <li key={p} className="flex gap-2.5">
                      <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-green-700" fill="currentColor">
                        <path d="M10 1.7a8.3 8.3 0 1 0 0 16.6 8.3 8.3 0 0 0 0-16.6Zm-1.2 12-3.4-3.4 1.3-1.3 2.1 2.1 4.6-4.6 1.3 1.3-5.9 5.9Z" />
                      </svg>
                      {p}
                    </li>
                  ))}
                </ul>
                <div className="hidden sm:block">
                  <div className="scale-90 origin-top">
                    <PhoneFrame src={a.screen} alt={a.screenAlt} />
                  </div>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-5 border-t border-brand-100 pt-6">
                <div className="flex-1">
                  <ButtonLink href={a.install} variant="secondary" className="min-h-12 px-6 text-base">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
                    </svg>
                    Install {a.name}
                  </ButtonLink>
                  <p className="mt-3 text-sm text-muted">
                    {a.noAccount.text}{" "}
                    <Link href={a.noAccount.href} className="font-semibold text-brand-800 underline">
                      {a.noAccount.label}
                    </Link>
                  </p>
                </div>
                <figure className="hidden shrink-0 text-center lg:block">
                  <div className="h-28 w-28 rounded-xl bg-white p-1.5 ring-1 ring-brand-100 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr[a.key] }} />
                  <figcaption className="mt-1.5 text-xs font-semibold text-muted">Scan with your phone</figcaption>
                </figure>
              </div>
            </article>
          ))}
        </div>
      </Section>

      <Section tone="tint" eyebrow="Install in under a minute" title="How to install" intro="Open this page on your phone, tap the Install button for your app and sign in. If no install window appears, follow the steps for your phone.">
        <div className="grid gap-6 lg:grid-cols-2">
          <Steps
            title="Android phones"
            icon={
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 text-green-700" fill="currentColor">
                <path d="M17.6 9.5 19.4 6.4a.4.4 0 0 0-.7-.4l-1.8 3.2a11 11 0 0 0-9.8 0L5.3 6a.4.4 0 1 0-.7.4l1.8 3.1A10.4 10.4 0 0 0 1 18h22a10.4 10.4 0 0 0-5.4-8.5ZM7 15.3a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm10 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
              </svg>
            }
            steps={[
              <>Open this page in <strong>Chrome</strong> and tap <strong>Install</strong> under your app.</>,
              <>Tap <strong>Install</strong> again in the window that opens.</>,
              <>No window? Tap the menu <strong>⋮</strong> at the top right, then <strong>Install app</strong> or <strong>Add to Home screen</strong>.</>,
              <>Open <strong>My ChaseCare</strong> or <strong>ChaseCare Family</strong> from your home screen and sign in.</>,
            ]}
          />
          <Steps
            title="iPhone"
            icon={
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 text-brand-900" fill="currentColor">
                <path d="M16.4 12.6c0-2.5 2-3.6 2.1-3.7a4.6 4.6 0 0 0-3.6-2c-1.5-.2-3 .9-3.8.9s-2-.9-3.3-.8a4.9 4.9 0 0 0-4.1 2.5c-1.8 3-.5 7.6 1.3 10.1.9 1.2 1.9 2.6 3.2 2.5 1.3 0 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.3-1.2 3.1-2.5a11 11 0 0 0 1.4-2.9 4.4 4.4 0 0 1-2.9-4.1ZM14 5.3A4.4 4.4 0 0 0 15 2a4.6 4.6 0 0 0-3 1.5 4.2 4.2 0 0 0-1 3.2 3.8 3.8 0 0 0 3-1.4Z" />
              </svg>
            }
            steps={[
              <>Open this page in <strong>Safari</strong> and tap <strong>Install</strong> under your app.</>,
              <>Tap the <strong>Share</strong> button (the square with an arrow) at the bottom of the screen.</>,
              <>Scroll down, tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</>,
              <>Open the app from your home screen and sign in. To get notifications, tap <strong>Turn on notifications</strong> in the app.</>,
            ]}
          />
        </div>
      </Section>

      <Section eyebrow="Questions" title="Good to know">
        <div className="grid gap-4 lg:max-w-4xl">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-2xl bg-brand-50 px-5 ring-1 ring-brand-100 open:bg-white">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-semibold text-brand-900 [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden="true" className="text-2xl text-accent-600 transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-5 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-10 text-muted">
          Need help installing?{" "}
          <Link href="/contact" className="font-semibold text-brand-800 underline">
            Contact the office
          </Link>{" "}
          and we&apos;ll walk you through it.
        </p>
      </Section>
    </>
  );
}
