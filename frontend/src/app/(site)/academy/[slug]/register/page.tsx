import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourseRegistrationForm } from "@/components/academy/CourseRegistrationForm";
import { Badge, Container } from "@/components/ui";
import { eligibilityText, isLearnerType } from "@/lib/course-registrations";
import { getCourse } from "@/lib/content";
import { certificationLabel, formatMoney } from "@/lib/format";
import { formatHours } from "@/lib/learning";
import { getLiveServerClient } from "@/lib/supabase/client";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ as?: string; date?: string; waitlist?: string }> };

const DELIVERY: Record<string, string> = { in_person: "In person", online: "Online", blended: "In person or online" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourse(slug);
  return course ? { title: `Register: ${course.title}`, description: `Register for ${course.title} at the ChaseCare Academy.` } : {};
}

export default async function RegisterForCoursePage({ params, searchParams }: Props) {
  const [{ slug }, { as, date, waitlist }] = await Promise.all([params, searchParams]);
  const course = await getCourse(slug);
  if (!course) notFound();
  const db = getLiveServerClient(); // places left must be current
  const { data: dates } = db ? await db.rpc("course_dates", { course: course.id }) : { data: null };

  const facts = [
    course.duration_text ? ["Duration", course.duration_text] : null,
    ["Delivery", DELIVERY[course.delivery_mode] ?? course.delivery_mode],
    eligibilityText(course.eligible_professions) ? ["Who can join", eligibilityText(course.eligible_professions)!] : null,
    course.cpd_hours ? ["CPD hours", formatHours(Number(course.cpd_hours))] : null,
    ["Certificate", certificationLabel(course.certification_type)],
    ["Fee", course.fee_amount != null ? formatMoney(course.fee_amount, course.fee_currency) : "We'll confirm the fee"],
  ].filter((f): f is string[] => f !== null);

  return (
    <Container className="py-10 sm:py-14">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
        <Link href="/academy" className="underline underline-offset-4 hover:text-brand-800">
          ChaseCare Academy
        </Link>{" "}
        ›{" "}
        <Link href={`/academy/${course.slug}`} className="underline underline-offset-4 hover:text-brand-800">
          {course.title}
        </Link>{" "}
        › Register
      </nav>
      <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-accent-700">Course registration</p>
          <h1 className="mt-2 text-3xl font-bold text-brand-900 sm:text-4xl">Register for {course.title}</h1>
          <p className="mt-3 text-muted">It takes about two minutes. We&apos;ll contact you to confirm your place.</p>
          <div className="mt-8">
            <CourseRegistrationForm
              course={{ id: course.id, slug: course.slug, title: course.title, delivery_mode: course.delivery_mode, eligible_professions: course.eligible_professions }}
              initialType={isLearnerType(as) ? as : undefined}
              dates={dates ?? []}
              initialDate={date}
              waitlist={waitlist === "1"}
            />
          </div>
        </div>
        <aside className="h-fit rounded-3xl bg-brand-50 p-6 lg:sticky lg:top-32">
          <div className="mb-3 flex flex-wrap gap-2">
            {course.is_signature && <Badge tone="accent">Signature course</Badge>}
            {course.category && <Badge>{course.category}</Badge>}
          </div>
          <h2 className="text-xl font-bold text-brand-900">{course.title}</h2>
          {course.summary && <p className="mt-2 text-sm text-muted">{course.summary}</p>}
          <dl className="mt-5 space-y-3">
            {facts.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-b border-brand-100 pb-2 text-sm">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-medium text-brand-900">{value}</dd>
              </div>
            ))}
          </dl>
          <Link href={`/academy/${course.slug}`} className="mt-5 inline-block text-sm font-semibold text-brand-700 underline underline-offset-4">
            Read the full course details
          </Link>
        </aside>
      </div>
    </Container>
  );
}
