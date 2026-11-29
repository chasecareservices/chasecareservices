import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Container, EmptyState } from "@/components/ui";
import { isLearnerType } from "@/lib/course-registrations";
import { getCourses } from "@/lib/content";
import { formatMoney } from "@/lib/format";

export const metadata: Metadata = {
  title: "Register for a course",
  description: "Choose a ChaseCare Academy course and register in about two minutes.",
};

type Props = { searchParams: Promise<{ as?: string }> };

const DELIVERY: Record<string, string> = { in_person: "In person", online: "Online", blended: "In person or online" };
/** Which courses to show first for each kind of learner. */
const AUDIENCE_FOR: Record<string, string> = { student: "students", parent: "parents", professional: "professionals" };

export default async function ChooseCoursePage({ searchParams }: Props) {
  const { as } = await searchParams;
  const kind = isLearnerType(as) ? as : null;
  const first = kind ? AUDIENCE_FOR[kind] : undefined;
  const courses = [...(await getCourses())].sort(
    (a, b) => Number(b.audience === first) - Number(a.audience === first) || Number(b.is_signature) - Number(a.is_signature) || a.sort_order - b.sort_order,
  );
  const query = kind ? `?as=${kind}` : "";

  return (
    <Container className="py-10 sm:py-14">
      <p className="text-sm font-semibold uppercase tracking-wide text-accent-700">ChaseCare Academy</p>
      <h1 className="mt-2 text-3xl font-bold text-brand-900 sm:text-4xl">
        {kind === "student" ? "Start your career in care" : "Register for a course"}
      </h1>
      <p className="mt-3 max-w-2xl text-muted">
        {kind === "student"
          ? "Choose the course you'd like to start with. Not sure? Pick the one that sounds closest and tell us in the form: we'll help you plan your training."
          : "Choose the course you'd like to register for. On the next page you'll fill in a short form, and we'll contact you to confirm your place."}
      </p>

      {courses.length ? (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <li key={c.id}>
              <Link
                href={`/academy/${c.slug}/register${query}`}
                className="flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-brand-100 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-brand-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
              >
                <span className="mb-2 flex flex-wrap gap-2">
                  {c.is_signature && <Badge tone="accent">Signature course</Badge>}
                  {c.audience === first && <Badge>Recommended for you</Badge>}
                </span>
                <span className="text-lg font-bold text-brand-900">{c.title}</span>
                {c.summary && <span className="mt-1 line-clamp-3 text-sm text-muted">{c.summary}</span>}
                <span className="mt-auto pt-4 text-sm text-brand-800">
                  {[c.duration_text, DELIVERY[c.delivery_mode], c.fee_amount != null ? formatMoney(c.fee_amount, c.fee_currency) : null].filter(Boolean).join(" · ")}
                </span>
                <span className="mt-3 font-semibold text-accent-700">Register →</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-8">
          <EmptyState title="Course dates are being finalised">
            <Link href="/contact?topic=course_registration" className="font-semibold text-brand-700 underline">
              Register your interest
            </Link>{" "}
            and we&apos;ll let you know when the next intake opens.
          </EmptyState>
        </div>
      )}

      <p className="mt-10 text-sm text-muted">
        Registering a group of staff, or need a course that isn&apos;t listed?{" "}
        <Link href="/contact?topic=course_registration" className="font-semibold text-brand-700 underline">
          Contact the Academy
        </Link>
        .
      </p>
    </Container>
  );
}
