import type { Metadata } from "next";
import Link from "next/link";
import { CourseCard } from "@/components/cards";
import {
  ButtonLink,
  EmptyState,
  PageHero,
  Pathway,
  Section,
} from "@/components/ui";
import { Testimonials } from "@/components/Testimonials";
import { getCourses, getTestimonials, bannerFor } from "@/lib/content";
import { pathwayCourses } from "@/lib/pathway";
import { STUDENT_PATHWAY } from "@/lib/site-copy";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "ChaseCare Academy",
  description:
    "Care training, CPD and professional development — including our signature Care Beyond Care course.",
};

export default async function AcademyPage() {
  const [courses, testimonials] = await Promise.all([getCourses(), getTestimonials("academy")]);
  const signature = courses.filter((c) => c.is_signature);
  const others = courses.filter((c) => !c.is_signature);
  const pathway = pathwayCourses(courses);

  return (
    <>
      <PageHero
        image={await bannerFor("academy")}
        eyebrow="ChaseCare Academy"
        title="Training that prepares people to care well"
        intro="Competency-based training, continuous professional development and courses for parents and young people starting out in care."
        actions={
          <>
            <ButtonLink href="#courses">Explore Courses</ButtonLink>
            <ButtonLink href="/academy/register" variant="light">
              Register for a course
            </ButtonLink>
          </>
        }
      />

      {/* "Explore Courses" lands here. */}
      <div id="courses" className="scroll-mt-28" />
      {signature.length > 0 && (
        <Section eyebrow="Signature course" title="Care Beyond Care">
          <div className="grid gap-5 md:grid-cols-2">
            {signature.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        </Section>
      )}

      <Section tone="tint" title="Courses">
        {others.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        ) : (
          <EmptyState title="Course dates are being finalised">
            <Link
              href="/contact?topic=course_registration"
              className="font-semibold text-brand-700 underline"
            >
              Register your interest
            </Link>{" "}
            and we&apos;ll let you know when the next intake opens.
          </EmptyState>
        )}
        <p className="mt-8 max-w-3xl text-sm text-muted">
          Certificates: we clearly distinguish Chase internal certificates, CPD
          courses and courses with recognised external accreditation. A course
          is only described as accredited when that accreditation has been
          obtained.
        </p>
      </Section>

      {pathway.length > 1 && (
        <Section
          eyebrow="Learning pathway"
          title="Your path to becoming a professional caregiver"
          intro="Start at step 1 and build up, from the basics of care to specialist skills, first aid and practical placement. Each course recommends the next."
        >
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pathway.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/academy/${c.slug}`}
                  className="flex h-full items-start gap-4 rounded-2xl bg-white p-5 ring-1 ring-brand-100 transition hover:-translate-y-0.5 hover:ring-brand-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
                >
                  <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-brand-800 font-bold text-white">
                    {c.pathway_step}
                  </span>
                  <span>
                    <span className="sr-only">Step {c.pathway_step}: </span>
                    <span className="block font-bold text-brand-900">{c.title}</span>
                    {c.duration_text && <span className="block text-sm text-muted">{c.duration_text}</span>}
                    {c.practical_required && <span className="mt-1 block text-xs font-semibold text-accent-700">Includes a practical assessment</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Section>
      )}

      <Testimonials items={testimonials} eyebrow="Learner stories" title="What our learners say" />

      <Section
        id="student-programme"
        eyebrow="Student / Young Caregiver Programme"
        title="Start Your Career in Care"
        intro="You don't have to wait years to begin building your career in care. We provide structured training and development for SHS graduates and young people who want to become professional caregivers and support workers."
      >
        <Pathway steps={STUDENT_PATHWAY} />
        <div className="mt-8">
          <ButtonLink href="/academy/register?as=student">
            Start Your Care Career
          </ButtonLink>
        </div>
      </Section>

      <Section
        tone="tint"
        eyebrow="Parent & Family Learning Centre"
        title="Training for parents"
      >
        <p className="max-w-3xl text-lg text-muted">
          Understand special educational needs and disability: autism,
          communication, positive behaviour support, inclusive education,
          routines, emotional regulation and working with schools.
        </p>
        <div className="mt-6">
          <ButtonLink href="/parent-and-family-learning" variant="secondary">
            Explore Parent Training
          </ButtonLink>
        </div>
      </Section>
    </>
  );
}
