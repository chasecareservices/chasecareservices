import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSiteSettings } from "@/lib/content";
import { getPublishedFlyer, siteOrigin } from "@/lib/flyer-data";
import { flyerImageUrl } from "@/lib/flyers";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = await getPublishedFlyer(slug);
  if (!f) return { title: "Flyer" };
  const image = flyerImageUrl(siteOrigin(), f.slug, "square", f.updated_at);
  return {
    title: f.headline,
    description: f.subheading ?? undefined,
    // The flyer picture shows when the link is shared on WhatsApp, Facebook and elsewhere.
    openGraph: { title: f.headline, description: f.subheading ?? undefined, images: [f.design_path ? { url: image, alt: f.headline } : { url: image, width: 1080, height: 1080, alt: f.headline }], type: "website" },
    twitter: { card: "summary_large_image", title: f.headline, description: f.subheading ?? undefined, images: [image] },
  };
}

export default async function FlyerPage({ params }: Props) {
  const { slug } = await params;
  const [f, settings] = await Promise.all([getPublishedFlyer(slug), getSiteSettings()]);
  if (!f) notFound();
  const wa = settings.whatsapp_number?.replace(/[^\d]/g, "");
  return (
    <section className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_1fr] md:items-center lg:py-16">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/flyers/${f.slug}/image?size=square&v=${encodeURIComponent(f.updated_at)}`} alt={`${f.headline}. ${f.subheading ?? ""} ${(f.points ?? []).join(", ")}`} width={1080} height={1080} className="h-auto w-full rounded-2xl shadow-lg ring-1 ring-brand-100" />
      <div>
        <h1 className="text-3xl font-bold text-brand-900 sm:text-4xl">{f.headline}</h1>
        {f.subheading && <p className="mt-3 text-lg text-muted">{f.subheading}</p>}
        {!!f.points?.length && (
          <ul className="mt-5 space-y-2">
            {f.points.map((p) => (
              <li key={p} className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-400 text-xs font-bold text-brand-900">
                  ✓
                </span>
                {p}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={f.link_path} className="inline-flex min-h-12 items-center rounded-full bg-brand-800 px-6 font-semibold text-white hover:bg-brand-700">
            Find out more
          </Link>
          {wa && (
            <a href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hello, I saw your flyer: ${f.headline}`)}`} className="inline-flex min-h-12 items-center rounded-full border border-brand-200 bg-white px-6 font-semibold text-brand-800 hover:bg-brand-50">
              WhatsApp us
            </a>
          )}
          {settings.phone && (
            <a href={`tel:${settings.phone.replace(/\s/g, "")}`} className="inline-flex min-h-12 items-center rounded-full border border-brand-200 bg-white px-6 font-semibold text-brand-800 hover:bg-brand-50">
              Call {settings.phone}
            </a>
          )}
        </div>
        <p className="mt-6 text-sm">
          <a href={`/flyers/${f.slug}/pdf`} className="font-semibold text-brand-700 underline">
            Download the flyer to print (PDF)
          </a>
        </p>
      </div>
    </section>
  );
}
