import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ServiceCard } from "@/components/cards";
import { RelatedInfo } from "@/components/RelatedInfo";
import {
  ButtonLink,
  CheckList,
  EmptyState,
  PageHero,
  Section,
} from "@/components/ui";
import {
  getService,
  getServices,
  mediaUrl,
  serviceGallery,
  type ServiceGroup,
  bannerFor,
  getSiteSettings,
} from "@/lib/content";
import { paragraphs, phoneDigits, whatsappLink } from "@/lib/format";
import { servicePricing, serviceSteps, splitStep } from "@/lib/service-page";

export const SERVICE_GROUP_PATH: Record<ServiceGroup, string> = {
  care: "/care-services",
  diaspora: "/diaspora",
  respite: "/respite",
  // Professional & community support services live under Care Services.
  partnership: "/care-services",
};

export async function ServiceGrid({ group }: { group: ServiceGroup }) {
  const services = await getServices(group);
  if (!services.length) {
    return (
      <EmptyState title="Services are being updated">
        Please contact us to discuss what you need.
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {services.map((s) => (
        <ServiceCard
          key={s.id}
          service={s}
          basePath={SERVICE_GROUP_PATH[group]}
        />
      ))}
    </div>
  );
}

export async function serviceMetadata(slug: string): Promise<Metadata> {
  const service = await getService(slug);
  if (!service) return {};
  return {
    title: service.seo_title ?? service.name,
    description: service.seo_description ?? service.summary ?? undefined,
  };
}

const GROUP_LABEL: Record<ServiceGroup, string> = {
  care: "Care for Individuals & Families",
  diaspora: "Care from Abroad",
  respite: "Respite & Accommodation",
  partnership: "Professional & Community Support",
};

export async function ServiceDetail({ slug, group }: { slug: string; group: ServiceGroup }) {
  const service = await getService(slug);
  // Care Services pages show both family care and professional & community support.
  const sameSection = service && (service.service_group === group || (group === "care" && service.service_group === "partnership"));
  if (!service || !sameSection) notFound();
  const [allRelated, settings] = await Promise.all([getServices(service.service_group), getSiteSettings()]);
  const related = allRelated.filter((s) => s.id !== service.id).slice(0, 3);
  const enquiryHref =
    group === "respite"
      ? `/contact?topic=respite&service=${service.slug}`
      : group === "diaspora"
        ? `/register/client?abroad=1&service=${encodeURIComponent(service.slug)}`
        : `/register/client?service=${encodeURIComponent(service.slug)}`;
  const ctaLabel = service.cta_label || (group === "respite" ? "Make a respite enquiry" : "Request this service");
  const steps = serviceSteps(service);
  const pricing = servicePricing(service);
  const whatsapp = settings.whatsapp_number ? whatsappLink(settings.whatsapp_number, `Hello Chase Care, I'd like to ask about ${service.name}.`) : null;
  const sections = [
    paragraphs(service.description).length ? { id: "about", label: "About" } : null,
    service.audience ? { id: "who", label: "Who it's for" } : null,
    service.includes.length ? { id: "included", label: "What's included" } : null,
    { id: "how", label: "How it works" },
    { id: "pricing", label: "Pricing" },
    { id: "start", label: "How to start" },
  ].filter((x): x is { id: string; label: string } => x !== null);

  return (
    <>
      <PageHero
        images={serviceGallery(service)}
        image={service.image_path ? { src: mediaUrl(service.image_path), alt: "" } : await bannerFor(SERVICE_GROUP_PATH[group].slice(1))}
        eyebrow={GROUP_LABEL[service.service_group]}
        title={service.name}
        intro={service.summary}
        actions={
          <>
            <ButtonLink href={enquiryHref}>{ctaLabel}</ButtonLink>
            <ButtonLink href="#how" variant="light">
              How it works
            </ButtonLink>
          </>
        }
      />

      {/* On this page: jump to any of the five answers. */}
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
            {paragraphs(service.description).length > 0 && (
            <section id="about" aria-labelledby="about-h">
              <h2 id="about-h" className="sr-only">
                About {service.name}
              </h2>
              <div className="space-y-4 text-lg leading-relaxed">
                {paragraphs(service.description).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>
            )}

            {service.audience && (
              <section id="who" aria-labelledby="who-h" className="rounded-3xl bg-brand-50 p-6">
                <h2 id="who-h" className="text-2xl font-bold text-brand-900">
                  Who it&apos;s for
                </h2>
                <p className="mt-3 text-lg leading-relaxed text-ink">{service.audience}</p>
              </section>
            )}

            {service.includes.length > 0 && (
              <section id="included" aria-labelledby="included-h">
                <h2 id="included-h" className="mb-4 text-2xl font-bold text-brand-900">
                  What&apos;s included
                </h2>
                <CheckList items={service.includes} />
              </section>
            )}

            <section id="how" aria-labelledby="how-h">
              <h2 id="how-h" className="mb-5 text-2xl font-bold text-brand-900">
                How it works
              </h2>
              <ol className="space-y-4">
                {steps.map((step, i) => {
                  const [name, details] = splitStep(step);
                  return (
                    <li key={i} className="flex gap-4">
                      <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-brand-800 font-bold text-white">
                        {i + 1}
                      </span>
                      <p className="pt-1.5 leading-relaxed">
                        {details ? (
                          <>
                            <strong className="text-brand-900">{name}.</strong> {details}
                          </>
                        ) : (
                          name
                        )}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section id="pricing" aria-labelledby="pricing-h" className="rounded-3xl border border-brand-100 p-6">
              <h2 id="pricing-h" className="text-2xl font-bold text-brand-900">
                Pricing
              </h2>
              <p className="mt-3 text-lg leading-relaxed">{pricing}</p>
            </section>

            <section id="start" aria-labelledby="start-h" className="rounded-3xl bg-brand-800 p-6 text-white sm:p-8">
              <h2 id="start-h" className="text-2xl font-bold">
                How to start
              </h2>
              <p className="mt-2 text-brand-100">
                {group === "respite"
                  ? "Send us your enquiry and the dates you have in mind. We'll get back to you within one working day."
                  : "Fill in the short form and we'll call you back within one working day. Or talk to us now."}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <ButtonLink href={enquiryHref}>{ctaLabel}</ButtonLink>
                {settings.phone && (
                  <a href={`tel:${phoneDigits(settings.phone)}`} className="inline-flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-semibold text-brand-800 hover:bg-brand-50">
                    Call {settings.phone}
                  </a>
                )}
                {whatsapp && (
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-green-700 px-5 text-sm font-semibold text-white hover:bg-green-800">
                    WhatsApp us
                  </a>
                )}
              </div>
            </section>
          </div>

          <div className="h-fit space-y-6 lg:sticky lg:top-32">
            <aside aria-label="At a glance" className="rounded-3xl bg-brand-50 p-6">
              <h2 className="font-semibold text-brand-900">At a glance</h2>
              <dl className="mt-3 space-y-3 text-sm">
                <div>
                  <dt className="text-muted">Service</dt>
                  <dd className="font-medium text-brand-900">{service.name}</dd>
                </div>
                <div>
                  <dt className="text-muted">Part of</dt>
                  <dd className="font-medium text-brand-900">{GROUP_LABEL[service.service_group]}</dd>
                </div>
                <div>
                  <dt className="text-muted">Getting started</dt>
                  <dd className="font-medium text-brand-900">{steps.length} simple steps, starting with a free conversation</dd>
                </div>
              </dl>
              <p className="mt-4 rounded-xl bg-white p-3 text-sm leading-relaxed">
                <strong className="text-brand-900">Safe, checked caregivers.</strong> Every caregiver is interviewed, reference- and background-checked and
                trained before their first visit.{" "}
                <Link href="/safeguarding" className="font-semibold text-brand-700 underline">
                  Our safeguarding promise
                </Link>
              </p>
              <div className="mt-5 flex flex-col gap-3">
                <ButtonLink href={enquiryHref}>{ctaLabel}</ButtonLink>
                {group !== "diaspora" && (
                  <ButtonLink href="/diaspora" variant="outline">
                    Arranging care from abroad?
                  </ButtonLink>
                )}
              </div>
            </aside>
            <RelatedInfo pathname={`${SERVICE_GROUP_PATH[group]}/${service.slug}`} />
          </div>
        </div>
      </Section>
      {related.length > 0 && (
        <Section tone="tint" title="Related services">
          <div className="grid gap-5 md:grid-cols-3">
            {related.map((s) => (
              <ServiceCard key={s.id} service={s} basePath={SERVICE_GROUP_PATH[s.service_group]} />
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
