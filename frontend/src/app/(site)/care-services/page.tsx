import type { Metadata } from "next";
import Link from "next/link";
import { CourseCard } from "@/components/cards";
import { ServiceGrid } from "@/components/services";
import { ButtonLink, PageHero, Section } from "@/components/ui";
import { bannerFor, getCourses } from "@/lib/content";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Care Services",
  description:
    "Care for individuals and families, professional and community support, care arranged from abroad, and caregiver training with the ChaseCare Academy, in Ghana.",
};

/** The four ways we help, shown as a quick guide at the top of the page. */
const GROUPS = [
  {
    id: "families",
    title: "Care for Individuals & Families",
    text: "Home care, elderly care, disability and autism support, companionship, nanny and childcare.",
  },
  {
    id: "professional",
    title: "Professional & Community Support",
    text: "Therapy, hospital and school support, respite care and community support.",
  },
  {
    id: "abroad",
    title: "Care from Abroad",
    text: "Living outside Ghana? We arrange and coordinate care for your loved ones, with regular updates.",
  },
  {
    id: "academy",
    title: "ChaseCare Academy",
    text: "Courses for caregivers, young people starting out, parents and families.",
  },
];

export default async function CareServicesPage() {
  const courses = (await getCourses())
    .sort((a, b) => Number(b.is_signature) - Number(a.is_signature))
    .slice(0, 3);
  return (
    <>
      <PageHero
        image={await bannerFor("care-services")}
        eyebrow="Care Services"
        title="Professional, person-centred care"
        intro="Care tailored to each person's needs, preferences, culture and circumstances — delivered by trained, supported carers."
        actions={
          <>
            <ButtonLink href="/register/client">Request Care</ButtonLink>
            <ButtonLink href="/diaspora" variant="light">
              Arrange care from abroad
            </ButtonLink>
          </>
        }
      />

      <Section eyebrow="Find the right support" title="How we can help">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {GROUPS.map((g, i) => (
            <li key={g.id}>
              <Link
                href={`#${g.id}`}
                className="flex h-full flex-col rounded-2xl bg-brand-50 p-5 ring-1 ring-brand-100 transition hover:-translate-y-0.5 hover:ring-brand-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
              >
                <span
                  aria-hidden="true"
                  className="mb-3 flex h-9 w-9 items-center justify-center rounded-full bg-accent-500 font-bold text-brand-950"
                >
                  {i + 1}
                </span>
                <span className="text-lg font-bold text-brand-900">
                  {g.title}
                </span>
                <span className="mt-1 text-sm text-muted">{g.text}</span>
                <span className="mt-auto pt-3 text-sm font-semibold text-accent-700">
                  See services ↓
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="families"
        tone="tint"
        eyebrow="1 · For individuals and families"
        title="Care for Individuals & Families"
        intro="Support at home for older people, children and adults with disabilities or autism, and anyone who needs a helping hand."
      >
        <ServiceGrid group="care" />
      </Section>

      <Section
        id="professional"
        eyebrow="2 · Professional and community support"
        title="Professional & Community Support"
        intro="Specialist and short-term support, working alongside hospitals, schools, therapists and community organisations."
      >
        <ServiceGrid group="partnership" />
        <h3 className="mb-5 mt-12 text-2xl font-bold text-brand-900">
          Respite & accommodation
        </h3>
        <ServiceGrid group="respite" />
      </Section>

      <Section
        id="abroad"
        tone="tint"
        eyebrow="3 · For families outside Ghana"
        title="Care from Abroad"
        intro="We become your trusted team on the ground: visits, care, hospital support and clear updates, wherever you live."
      >
        <ServiceGrid group="diaspora" />
        <div className="mt-8">
          <ButtonLink href="/register/client?abroad=1">
            Arrange Care from Abroad
          </ButtonLink>
        </div>
      </Section>

      <Section
        id="academy"
        eyebrow="4 · Training and learning"
        title="ChaseCare Academy"
        intro="Courses for caregivers and care professionals, a programme for young people starting their career in care, and learning for parents and families."
      >
        {courses.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        )}
        <div className="mt-8">
          <ButtonLink href="/academy">Explore Courses</ButtonLink>
        </div>
      </Section>
    </>
  );
}
