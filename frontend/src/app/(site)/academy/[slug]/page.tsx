import Link from "next/link";
import type { Metadata } from "next";
import { CmsPageView, cmsPageMetadata } from "@/components/CmsPageView";
import { PageBlocks, toBlocks } from "@/components/PageBlocks";
import { RelatedInfo } from "@/components/RelatedInfo";
import { Badge, ButtonLink, CheckList, PageHero, Section } from "@/components/ui";
import { TeamPhoto } from "@/components/TeamPhoto";
import { Testimonials } from "@/components/Testimonials";
import { getCourse, getTestimonials, courseImage, mediaUrl } from "@/lib/content";
import { DELIVERY_LABEL, placesLabel, sessionDates } from "@/lib/course-sessions";
import { certificationLabel, formatMoney } from "@/lib/format";
import { formatHours, groupBySection } from "@/lib/learning";
import { getLiveServerClient, getServerClient } from "@/lib/supabase/client";
import { eligibilityText } from "@/lib/course-registrations";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

const DELIVERY: Record<string, string> = { in_person: "In person", online: "Online", blended: "Blended" };

/** What each kind of certificate means, in plain words. */
const CERTIFICATE_EXPLAINED: Record<string, string> = {
  internal: "A Chase Care certificate showing you completed the course and passed its assessment. It is not an external qualification.",
  cpd: "A certificate of Continuing Professional Development (CPD) hours, for your professional record.",
  externally_accredited: "A qualification accredited by the external body named below.",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourse(slug);
  // Not a course: it may be an Academy page such as /academy/workforce-standards.
  if (!course) return cmsPageMetadata(`academy/${slug}`);
  return { title: course.seo_title ?? course.title, description: course.seo_description ?? course.summary ?? undefined };
}

export default async function CoursePage({ params }: Props) {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) return <CmsPageView slug={`academy/${slug}`} />;
  const supabase = getServerClient();
  // Dates are read live, so "places left" is always current.
  const live = getLiveServerClient();
  const [{ data: outline }, { data: dates }, { data: trainers }] = supabase && live
    ? await Promise.all([
        course.online_enabled ? supabase.rpc("course_outline", { course: course.id }) : Promise.resolve({ data: null }),
        live.rpc("course_dates", { course: course.id }),
        supabase.rpc("course_trainer_profiles", { course: course.id }),
      ])
    : [{ data: null }, { data: null }, { data: null }];
  const lessons = outline ?? [];
  const testimonials = await getTestimonials("academy");
  const minutes = lessons.reduce((s, l) => s + (l.minutes ?? 0), 0);
  const upcoming = dates ?? [];
  const next = upcoming.find((d) => d.places_left === null || d.places_left > 0);
  const registerHref = `/academy/${course.slug}/register`;

  const facts = [
    next ? { label: "Next date", value: sessionDates(next.starts_on, next.ends_on) } : null,
    course.duration_text ? { label: "Duration", value: course.duration_text } : null,
    { label: "Delivery", value: DELIVERY[course.delivery_mode] ?? course.delivery_mode },
    eligibilityText(course.eligible_professions) ? { label: "Who can join", value: eligibilityText(course.eligible_professions)! } : null,
    course.venue ? { label: "Venue", value: course.venue } : null,
    course.cpd_hours ? { label: "CPD hours", value: formatHours(Number(course.cpd_hours)) } : null,
    lessons.length ? { label: "Online lessons", value: `${lessons.length}${minutes ? ` (about ${Math.max(1, Math.round(minutes / 60))} h)` : ""}` } : null,
    { label: "Certificate", value: certificationLabel(course.certification_type) },
    course.accrediting_body ? { label: "Accredited by", value: course.accrediting_body } : null,
    { label: "Fee", value: course.fee_amount != null ? formatMoney(course.fee_amount, course.fee_currency) : "Contact us" },
  ].filter((f): f is { label: string; value: string } => f !== null);

  const sections = [
    { id: "overview", label: "Overview" },
    course.who_for ? { id: "who", label: "Who it's for" } : null,
    course.learning_outcomes.length ? { id: "learn", label: "What you'll learn" } : null,
    course.syllabus.length || lessons.length ? { id: "content", label: "Course content" } : null,
    { id: "assessment", label: "Assessment & certificate" },
    { id: "dates", label: "Dates" },
    (trainers ?? []).length ? { id: "trainers", label: "Trainers" } : null,
  ].filter((x): x is { id: string; label: string } => x !== null);

  return (
    <>
      <PageHero
        image={courseImage(course) ?? undefined}
        eyebrow={course.is_signature ? "Signature course" : (course.category ?? "ChaseCare Academy")}
        title={course.title}
        intro={course.summary}
        actions={
          <>
            <ButtonLink href={registerHref}>Register for this course</ButtonLink>
            <ButtonLink href="#dates" variant="light">
              {upcoming.length ? "See dates" : "Dates & details"}
            </ButtonLink>
          </>
        }
      />

      <nav aria-label="On this page" className="border-b border-brand-100 bg-white">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
          {sections.map((x) => (
            <a key={x.id} href={`#${x.id}`} className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-50">
              {x.label}
            </a>
          ))}
        </div>
      </nav>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-12">
            <section id="overview" aria-label="Overview">
              <PageBlocks blocks={toBlocks(course.description)} />
              {!toBlocks(course.description).length && course.summary && <p className="text-lg leading-relaxed">{course.summary}</p>}
            </section>

            {course.who_for && (
              <section id="who" aria-labelledby="who-h" className="rounded-3xl bg-brand-50 p-6">
                <h2 id="who-h" className="text-2xl font-bold text-brand-900">
                  Who it&apos;s for
                </h2>
                <p className="mt-3 whitespace-pre-line text-lg leading-relaxed">{course.who_for}</p>
                {course.entry_requirements && (
                  <>
                    <h3 className="mt-5 font-semibold text-brand-900">Entry requirements</h3>
                    <p className="mt-1 whitespace-pre-line leading-relaxed">{course.entry_requirements}</p>
                  </>
                )}
              </section>
            )}

            {course.learning_outcomes.length > 0 && (
              <section id="learn" aria-labelledby="learn-h">
                <h2 id="learn-h" className="mb-4 text-2xl font-bold text-brand-900">
                  What you will learn
                </h2>
                <CheckList items={course.learning_outcomes} />
              </section>
            )}

            {(course.syllabus.length > 0 || lessons.length > 0) && (
              <section id="content" aria-labelledby="content-h">
                <h2 id="content-h" className="mb-4 text-2xl font-bold text-brand-900">
                  Course content
                </h2>
                {course.syllabus.length > 0 && (
                  <ol className="mb-6 divide-y divide-brand-100 rounded-2xl bg-white ring-1 ring-brand-100">
                    {course.syllabus.map((topic, i) => (
                      <li key={i} className="flex gap-4 px-4 py-3">
                        <span className="w-6 flex-none font-semibold text-accent-700">{i + 1}</span>
                        <span>{topic}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {lessons.length > 0 && (
                  <>
                    <h3 className="mb-3 font-semibold text-brand-900">Online lessons</h3>
                    {groupBySection(lessons).map((g, gi) => (
                      <div key={gi} className="mb-4">
                        {g.section && <h4 className="mb-2 font-semibold text-brand-800">{g.section}</h4>}
                        <ol className="divide-y divide-brand-100 rounded-2xl bg-white ring-1 ring-brand-100">
                          {g.lessons.map((l, li) => (
                            <li key={li} className="flex justify-between gap-4 px-4 py-3">
                              <span>{l.title}</span>
                              {l.minutes && <span className="text-sm text-muted">{l.minutes} min</span>}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))}
                    <p className="text-sm text-muted">
                      Learn at your own pace on your phone or computer. Already enrolled?{" "}
                      <Link href="/learn" className="font-semibold text-brand-700 underline">
                        Sign in to start learning
                      </Link>
                      .
                    </p>
                  </>
                )}
              </section>
            )}

            <section id="assessment" aria-labelledby="assessment-h">
              <h2 id="assessment-h" className="mb-4 text-2xl font-bold text-brand-900">
                Assessment &amp; certificate
              </h2>
              {course.assessment && <p className="mb-4 whitespace-pre-line text-lg leading-relaxed">{course.assessment}</p>}
              {course.practical_required && (
                <p className="mb-4 rounded-2xl bg-accent-50 p-4 text-sm leading-relaxed text-ink">
                  <strong className="text-brand-900">Includes a practical assessment.</strong> A trainer checks your skills in person (or by live video) before your
                  certificate is issued{course.practical_description ? `: ${course.practical_description}` : ""}.
                </p>
              )}
              <div className="rounded-2xl border border-brand-100 p-5">
                <p className="font-semibold text-brand-900">{certificationLabel(course.certification_type)}</p>
                <p className="mt-1 text-sm text-muted">{CERTIFICATE_EXPLAINED[course.certification_type] ?? ""}</p>
                {course.accrediting_body && (
                  <p className="mt-2 text-sm">
                    Accredited by <strong>{course.accrediting_body}</strong>
                    {course.accreditation_reference ? ` (ref. ${course.accreditation_reference})` : ""}.
                  </p>
                )}
                <p className="mt-2 text-sm text-muted">
                  Our trainers are checked and trained like our care workers: see our{" "}
                  <Link href="/safeguarding" className="font-semibold text-brand-700 underline">
                    Safeguarding Statement
                  </Link>
                  .
                </p>
                <p className="mt-2 text-sm text-muted">
                  Every certificate has a number that employers can check on our{" "}
                  <Link href="/certificates/verify" className="font-semibold text-brand-700 underline">
                    certificate checker
                  </Link>
                  .
                </p>
              </div>
              {course.what_to_bring && (
                <>
                  <h3 className="mt-6 font-semibold text-brand-900">What to bring</h3>
                  <p className="mt-1 whitespace-pre-line leading-relaxed">{course.what_to_bring}</p>
                </>
              )}
              {!course.who_for && course.entry_requirements && (
                <>
                  <h3 className="mt-6 font-semibold text-brand-900">Entry requirements</h3>
                  <p className="mt-1 whitespace-pre-line leading-relaxed">{course.entry_requirements}</p>
                </>
              )}
            </section>

            <section id="dates" aria-labelledby="dates-h">
              <h2 id="dates-h" className="mb-4 text-2xl font-bold text-brand-900">
                Upcoming dates
              </h2>
              {upcoming.length ? (
                <ul className="space-y-3">
                  {upcoming.map((d) => {
                    const left = placesLabel(d.places_left);
                    const full = d.places_left !== null && d.places_left <= 0;
                    return (
                      <li key={d.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 ring-1 ring-brand-100">
                        <div>
                          <p className="text-lg font-semibold text-brand-900">{sessionDates(d.starts_on, d.ends_on)}</p>
                          <p className="text-sm text-muted">
                            {[d.time_text, DELIVERY_LABEL[d.delivery], d.location, d.trainer_name ? `with ${d.trainer_name}` : null, d.note].filter(Boolean).join(" · ")}
                          </p>
                          {left && <p className={`mt-1 text-sm font-semibold ${full ? "text-red-800" : "text-green-800"}`}>{left}</p>}
                        </div>
                        {full ? (
                          <ButtonLink href={`${registerHref}?waitlist=1`} variant="outline">
                            Join the waiting list
                          </ButtonLink>
                        ) : (
                          <ButtonLink href={`${registerHref}?date=${d.id}`}>Register for this date</ButtonLink>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-2xl bg-brand-50 p-5">
                  <p className="font-semibold text-brand-900">New dates coming soon</p>
                  <p className="mt-1 text-sm text-muted">Register your interest and we&apos;ll contact you as soon as the next dates are confirmed.</p>
                  <ButtonLink href={registerHref} className="mt-4">
                    Register your interest
                  </ButtonLink>
                </div>
              )}
            </section>

            {(trainers ?? []).length > 0 && (
              <section id="trainers" aria-labelledby="trainers-h">
                <h2 id="trainers-h" className="mb-4 text-2xl font-bold text-brand-900">
                  Your {trainers!.length === 1 ? "trainer" : "trainers"}
                </h2>
                <ul className="space-y-4">
                  {trainers!.map((t) => {
                    const photo = mediaUrl(t.photo_path);
                    return (
                      <li key={t.id} className="flex gap-4 rounded-2xl bg-white p-5 ring-1 ring-brand-100">
                        {photo && <TeamPhoto src={photo} alt={t.full_name} crop={typeof t.photo_crop === "string" ? t.photo_crop : null} className="h-20 w-20" />}
                        <div>
                          <p className="text-lg font-semibold text-brand-900">{t.full_name}</p>
                          {t.job_title && <p className="text-sm font-medium text-accent-700">{t.job_title}</p>}
                          {t.qualifications && <p className="mt-1 text-sm text-muted">{t.qualifications}</p>}
                          {t.bio && <p className="mt-2 text-sm leading-relaxed">{t.bio}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>

          <div className="h-fit space-y-6 lg:sticky lg:top-32">
            <aside className="rounded-3xl bg-brand-50 p-6">
              <div className="mb-4 flex flex-wrap gap-2">
                {course.is_signature && <Badge tone="accent">Signature course</Badge>}
                <Badge>{certificationLabel(course.certification_type)}</Badge>
              </div>
              <dl className="space-y-3">
                {facts.map((f) => (
                  <div key={f.label} className="flex justify-between gap-4 border-b border-brand-100 pb-2 text-sm">
                    <dt className="text-muted">{f.label}</dt>
                    <dd className="text-right font-medium text-brand-900">{f.value}</dd>
                  </div>
                ))}
              </dl>
              <ButtonLink href={next ? `${registerHref}?date=${next.id}` : registerHref} className="mt-6 w-full">
                Register for this course
              </ButtonLink>
            </aside>
            <RelatedInfo pathname={`/academy/${course.slug}`} />
          </div>
        </div>
      </Section>
      <Testimonials items={testimonials} eyebrow="Learner stories" title="What our learners say" tone="tint" max={3} />
    </>
  );
}
