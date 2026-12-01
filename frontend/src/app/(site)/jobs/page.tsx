import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState, PageHero, Section } from "@/components/ui";
import { bannerFor } from "@/lib/content";
import { applyHref, closingLabel, getJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Job Vacancies",
  description: "Open care jobs with Chase Care Services in Ghana: caregivers, nurses, support workers and nannies. See the details and apply online.",
};

export default async function JobsPage() {
  const jobs = await getJobs();

  return (
    <>
      <PageHero
        image={await bannerFor("join-our-team")}
        eyebrow="Careers"
        title="Job vacancies"
        intro="See the jobs open now and apply online in about 5 minutes. Every worker is screened and trained before their first placement."
      />
      <Section>
        {jobs.length ? (
          <ul className="grid gap-5 lg:max-w-4xl">
            {jobs.map((job) => (
              <li key={job.id}>
                <article aria-labelledby={`job-${job.id}`} className="rounded-3xl bg-white p-6 ring-1 ring-brand-100 sm:p-8">
                  <h2 id={`job-${job.id}`} className="text-2xl font-bold text-brand-900">
                    {job.title}
                  </h2>
                  <p className="mt-3 flex flex-wrap gap-2">
                    {job.location && <Badge>📍 {job.location}</Badge>}
                    {job.job_type && <Badge tone="accent">{job.job_type}</Badge>}
                    {job.pay && <Badge tone="neutral">{job.pay}</Badge>}
                  </p>
                  {job.summary && <p className="mt-4 text-lg text-muted">{job.summary}</p>}
                  {(job.description || job.requirements.length > 0) && (
                    <details className="group mt-4">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-800 underline-offset-4 hover:underline">
                        More about this job
                      </summary>
                      {job.description && <p className="mt-3 whitespace-pre-line">{job.description}</p>}
                      {job.requirements.length > 0 && (
                        <>
                          <h3 className="mt-5 font-bold text-brand-900">What we&apos;re looking for</h3>
                          <ul className="mt-2 list-disc space-y-1 pl-6">
                            {job.requirements.map((r) => (
                              <li key={r}>{r}</li>
                            ))}
                          </ul>
                        </>
                      )}
                    </details>
                  )}
                  <div className="mt-6 flex flex-wrap items-center gap-4">
                    <ButtonLink href={applyHref(job)}>Apply for this job</ButtonLink>
                    <span className="text-sm font-semibold text-muted">{closingLabel(job.closing_date)}</span>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No vacancies are open right now">
            New jobs are added here as soon as they open. You can still{" "}
            <Link href="/register/worker" className="font-semibold text-brand-800 underline">
              send us your details
            </Link>{" "}
            and we&apos;ll contact you when a suitable job comes up.
          </EmptyState>
        )}
        {jobs.length > 0 && (
          <p className="mt-10 text-muted">
            Don&apos;t see the right job?{" "}
            <Link href="/register/worker" className="font-semibold text-brand-800 underline">
              Send us your details
            </Link>{" "}
            and we&apos;ll contact you when one comes up.
          </p>
        )}
      </Section>
    </>
  );
}
