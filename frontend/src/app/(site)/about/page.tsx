import type { Metadata } from "next";
import Image from "next/image";
import { TeamPhoto } from "@/components/TeamPhoto";
import Link from "next/link";
import { HighlightBox } from "@/components/HighlightBox";
import { ImpactStats, RecognitionList } from "@/components/Impact";
import { RelatedInfo } from "@/components/RelatedInfo";
import { BandHero, CheckList, Container, EmptyState } from "@/components/ui";
import { getPartners, getTeamMembers, mediaUrl, type TeamMember, bannerFor } from "@/lib/content";
import { MISSION, MISSION_POINTS, TEAM_COPY, VALUES, VISION, WHAT_WE_DO, WHAT_WE_DO_INTRO, CHASE_MEANING } from "@/lib/site-copy";
import { ABOUT_TEAM_STRIP } from "@/lib/images";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "About Us",
  description: "Who we are, our vision and mission, our values, leadership and partners.",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

/** A card for one person, or for a pair sharing a role ("Sinead Rose & Nana Mensah"). */
function PersonCard({ person }: { person: TeamMember }) {
  const photo = mediaUrl(person.photo_path);
  const people = person.full_name.split("&").map((n) => n.trim()).filter(Boolean);
  return (
    <article className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm">
      {photo ? (
        <TeamPhoto src={photo} alt={person.full_name} crop={person.photo_crop} />
      ) : (
        <div aria-hidden="true" className="flex -space-x-3">
          {people.map((n, i) => (
            <div
              key={n}
              className={`flex h-20 w-20 items-center justify-center rounded-full text-xl font-bold ring-4 ring-white ${
                i % 2 ? "bg-accent-100 text-accent-700" : "bg-brand-100 text-brand-700"
              }`}
            >
              {initials(n)}
            </div>
          ))}
        </div>
      )}
      <h4 className="mt-4 text-lg font-semibold text-brand-900">{person.full_name}</h4>
      {person.position && <p className="text-sm font-semibold text-accent-700">{person.position}</p>}
      {person.tagline && <p className="mt-1 text-sm text-brand-700">📍 {person.tagline}</p>}
      {person.bio &&
        person.bio
          .split(/\n\s*\n/)
          .map((para) => para.trim())
          .filter(Boolean)
          .map((para, i) => (
            <p key={i} className="mt-3 text-sm leading-relaxed text-muted">
              {para}
            </p>
          ))}
    </article>
  );
}

/** Ambassadors, volunteers and the board: names only, as a list of chips. */
function NameList({ title, tagline, text, people }: { title: string; tagline?: string; text: string; people: TeamMember[] }) {
  if (!people.length) return null;
  return (
    <div className="rounded-2xl bg-brand-50 p-6">
      <h3 className="text-xl font-bold text-brand-900">{title}</h3>
      {tagline && <p className="mt-1 text-sm text-brand-700">📍 {tagline}</p>}
      <ul className="mt-4 flex flex-wrap gap-2">
        {people.map((p) => (
          <li key={p.id} className="rounded-full bg-white px-4 py-1.5 text-[0.9375rem] font-medium text-brand-900 ring-1 ring-brand-100">
            {p.full_name}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[0.9375rem] text-muted">{text}</p>
    </div>
  );
}

export default async function AboutPage() {
  const [people, partners] = await Promise.all([getTeamMembers(["team", "ambassador", "volunteer", "board"]), getPartners()]);
  const team = people.filter((p) => p.kind === "team");
  const of = (kind: string) => people.filter((p) => p.kind === kind);
  const groups = [
    ...TEAM_COPY.sections.map((title) => ({ title, people: team.filter((p) => p.team_section === title) })),
    { title: "More of our team", people: team.filter((p) => !TEAM_COPY.sections.some((t) => t === p.team_section)) },
  ].filter((g) => g.people.length);

  return (
    <>
      <BandHero eyebrow="About Us" title="Who We Are" image={await bannerFor("about")} people={ABOUT_TEAM_STRIP} />
      <ImpactStats />

      <Container className="grid gap-12 py-14 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
        <div className="max-w-3xl space-y-14 text-[1.0625rem] leading-relaxed text-ink">
          <section id="who-we-are" className="scroll-mt-32 space-y-5">
            <h2 className="text-3xl font-bold tracking-tight text-brand-900 sm:text-4xl">One mission: quality care for every family</h2>
            <p>
              Chase Care Services is a Ghana-based care and support organisation. We provide person-centred care, professional
              support, training, respite and wellbeing services for individuals, families, carers and healthcare professionals —
              in Ghana, and for Ghanaian families around the world who need trusted care for a loved one at home.
            </p>
            <p>
              Every person we support arrives with their own needs, their own family and their own story. Caring for each of
              them as an individual — with compassion, dignity and skill — is the mission we were built on.
            </p>

            <div className="rounded-2xl border border-brand-100 p-6">
              <p className="text-sm font-semibold uppercase tracking-widest text-accent-600">What CHASE stands for</p>
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xl font-bold text-brand-900">
                {CHASE_MEANING.map((word) => (
                  <span key={word}>
                    <span className="text-accent-600">{word[0]}</span>
                    {word.slice(1)}
                  </span>
                ))}
              </p>
              <p className="mt-3 text-muted">
                We do not simply provide care: we build trust, preserve dignity and empower lives.{" "}
                <Link href="/about/how-we-care" className="font-medium text-brand-700 underline underline-offset-2">
                  Read how we care
                </Link>
                .
              </p>
            </div>

            <h3 className="pt-4 text-2xl font-bold text-brand-900">What we do</h3>
            <HighlightBox intro={WHAT_WE_DO_INTRO} items={WHAT_WE_DO} />
          </section>

          <section id="our-story" aria-labelledby="our-story-h" className="scroll-mt-32">
            <div className="grid gap-8 rounded-3xl bg-brand-50 p-6 sm:grid-cols-[minmax(0,15rem)_1fr] sm:p-8">
              <figure className="mx-auto w-full max-w-60 sm:max-w-none">
                <Image
                  src="/images/about/jonathan.jpg"
                  alt="Jonathan, smiling, in a light blue shirt outdoors"
                  width={800}
                  height={1200}
                  sizes="(min-width: 640px) 15rem, 60vw"
                  className="aspect-[2/3] w-full rounded-2xl object-cover object-top shadow-sm"
                />
                <figcaption className="mt-2 text-center text-sm text-muted">Jonathan, whose journey inspired ChaseCare Services</figcaption>
              </figure>
              <div className="space-y-4">
                <p className="text-sm font-semibold uppercase tracking-widest text-accent-600">Our story</p>
                <h2 id="our-story-h" className="text-2xl font-bold text-brand-900 sm:text-3xl">
                  The Heart Behind ChaseCare Services
                </h2>
                <p>
                  ChaseCare Services was born from a deeply personal journey — caring for Jonathan, who has autism spectrum disorder.
                  As Jonathan journeyed through childhood into adulthood, finding the right care, guidance and support became central
                  to helping him develop independence, build essential life skills and reach his potential.
                </p>
                <p>
                  The dedication and compassion of the carers who supported Jonathan showed us the profound difference that quality,
                  person-centred care can make. His journey became the inspiration behind ChaseCare Services and our commitment to
                  providing that same standard of care to others.
                </p>
                <p>
                  We believe every individual deserves to be cared for, helped, assisted, supported and empowered — regardless of their
                  health condition or disability. Our services are built around compassion, dignity, respect and a genuine
                  understanding of each person&apos;s unique needs.
                </p>
                <p className="border-l-4 border-accent-500 pl-4 font-semibold text-brand-900">
                  ChaseCare Services exists to make a difference in people&apos;s lives, just as the right care made a difference in
                  Jonathan&apos;s.
                </p>
              </div>
            </div>
          </section>

          <section id="who-we-are-today" className="scroll-mt-32 space-y-5">
            <h2 className="text-2xl font-bold text-brand-900">Who we are today</h2>
            <p>
              We are building more than a care agency: an integrated care ecosystem around three pillars —{" "}
              <strong className="text-brand-900">Care</strong> for individuals and families,{" "}
              <strong className="text-brand-900">Careers</strong> for caregivers and healthcare professionals, and{" "}
              <strong className="text-brand-900">Community</strong> through wellbeing, inclusion, education and partnership.
            </p>
            <p>
              Our promise is simple: no placement without appropriate preparation. Every caregiver is screened, trained and
              assessed before they support a client, and supported throughout their work with us through our{" "}
              <Link href="/wellbeing" className="font-medium text-brand-700 underline underline-offset-2">
                Wellbeing Hub
              </Link>
              .
            </p>
            <p>
              We work in partnership with families, schools, hospitals, community organisations and healthcare partners, because
              the best care is built together.
            </p>
          </section>

          <section id="vision-and-mission" className="scroll-mt-32 space-y-6">
            <h2 className="text-2xl font-bold text-brand-900">Vision &amp; mission</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="rounded-2xl bg-brand-50 p-6">
                <p className="text-sm font-semibold uppercase tracking-widest text-accent-700">Our vision</p>
                <p className="mt-2 text-brand-900">{VISION}</p>
              </div>
              <div className="rounded-2xl bg-brand-50 p-6">
                <p className="text-sm font-semibold uppercase tracking-widest text-accent-700">Our mission</p>
                <p className="mt-2 text-brand-900">{MISSION}</p>
              </div>
            </div>
            <CheckList items={MISSION_POINTS} columns={1} />
          </section>

          <section id="our-values" className="scroll-mt-32 space-y-5">
            <h2 className="text-2xl font-bold text-brand-900">Our values</h2>
            <dl className="grid gap-4 sm:grid-cols-2">
              {VALUES.map((v) => (
                <div key={v.name} className="border-l-4 border-accent-500 pl-4">
                  <dt className="font-semibold text-brand-900">{v.name}</dt>
                  <dd className="mt-1 text-[0.9375rem] text-muted">{v.text}</dd>
                </div>
              ))}
            </dl>
          </section>

          <RecognitionList />

          <section id="team" className="scroll-mt-32 space-y-8">
            <div className="space-y-3">
              <h2 className="text-2xl font-bold text-brand-900">{TEAM_COPY.title}</h2>
              <p className="text-lg font-semibold text-accent-700">{TEAM_COPY.subtitle}</p>
              {TEAM_COPY.intro.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
            {people.length ? (
              <>
                {groups.map((g) => (
                  <div key={g.title} className="space-y-4">
                    <h3 className="text-xl font-bold text-brand-900">{g.title}</h3>
                    <div className="grid gap-5 sm:grid-cols-2">
                      {g.people.map((p) => (
                        <PersonCard key={p.id} person={p} />
                      ))}
                    </div>
                  </div>
                ))}
                <NameList {...TEAM_COPY.ambassadors} people={of("ambassador")} />
                <NameList {...TEAM_COPY.volunteers} people={of("volunteer")} />
                <div id="board" className="scroll-mt-32">
                  <NameList {...TEAM_COPY.board} people={of("board")} />
                </div>
                <div className="space-y-3 rounded-2xl bg-brand-50 p-6">
                  <h3 className="text-xl font-bold text-brand-900">{TEAM_COPY.commitmentTitle}</h3>
                  {TEAM_COPY.commitmentIntro.map((t) => (
                    <p key={t} className="text-[0.9375rem]">{t}</p>
                  ))}
                  <p className="text-[0.9375rem] font-semibold text-brand-900">{TEAM_COPY.commitmentListIntro}</p>
                  <CheckList items={TEAM_COPY.commitments} columns={1} />
                </div>
                <div className="rounded-2xl border border-accent-200 bg-accent-50 p-6">
                  <h3 className="text-xl font-bold text-brand-900">{TEAM_COPY.closingTitle}</h3>
                  <p className="mt-2">{TEAM_COPY.closingText}</p>
                  <p className="mt-4 font-bold uppercase tracking-wide text-brand-900">{TEAM_COPY.signOff[0]}</p>
                  <p className="font-semibold text-accent-700">{TEAM_COPY.signOff[1]}</p>
                  <p className="text-sm text-brand-700">{TEAM_COPY.signOff[2]}</p>
                </div>
              </>
            ) : (
              <EmptyState title="Team profiles coming soon" />
            )}
          </section>

          <section id="partners" className="scroll-mt-32 space-y-5">
            <h2 className="text-2xl font-bold text-brand-900">Our partners</h2>
            {partners.length > 0 ? (
              <ul className="grid gap-4 sm:grid-cols-3">
                {partners.map((p) => {
                  const logo = mediaUrl(p.logo_path);
                  return (
                    <li key={p.id} className="flex min-h-24 items-center justify-center rounded-2xl border border-brand-100 p-4 text-center">
                      {logo ? (
                        <Image src={logo} alt={p.name} width={160} height={80} className="h-14 w-auto object-contain" />
                      ) : (
                        <span className="font-semibold text-brand-900">{p.name}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="Partner information coming soon">
                We work with healthcare providers, laboratories, insurers, schools, hospitals and community organisations.
              </EmptyState>
            )}
          </section>

          <p className="border-t border-brand-100 pt-8 text-xl italic text-brand-800">
            Quality Care. Compassionate Support. Empowered Lives.
          </p>
        </div>

        <aside className="lg:sticky lg:top-32 lg:h-fit">
          <RelatedInfo pathname="/about" />
        </aside>
      </Container>
    </>
  );
}
