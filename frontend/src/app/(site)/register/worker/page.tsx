import type { Metadata } from "next";
import Link from "next/link";
import { WorkerApplicationForm } from "@/components/forms/WorkerApplicationForm";
import { Container, PageHero } from "@/components/ui";
import { bannerFor } from "@/lib/content";
import { getJob } from "@/lib/jobs";

export const metadata: Metadata = {
  title: "Apply to Join Our Team",
  description: "Apply to work with Chase Care Services as a caregiver, nurse, support worker, nanny or healthcare professional in Ghana.",
};

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ job?: string }> };

export default async function WorkerApplicationPage({ searchParams }: Props) {
  const job = await getJob((await searchParams).job);
  return (
    <>
      <PageHero
        image={await bannerFor("join-our-team")}
        eyebrow="Careers"
        title={job ? `Apply: ${job.title}` : "Apply to join our team"}
        intro="It takes about 5 minutes. We'll contact you about an interview. Every worker is screened and trained before their first placement."
      />
      <Container className="max-w-3xl py-14">
        {job && (
          <p className="mb-8 rounded-2xl bg-brand-50 p-5 text-brand-900 ring-1 ring-brand-100">
            You&apos;re applying for <strong>{job.title}</strong>
            {job.location ? ` in ${job.location}` : ""}.{" "}
            <Link href="/jobs" className="font-semibold underline">
              See all vacancies
            </Link>
          </p>
        )}
        <WorkerApplicationForm job={job ? { title: job.title, role: job.role } : null} />
      </Container>
    </>
  );
}
