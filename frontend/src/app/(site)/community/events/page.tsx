import type { Metadata } from "next";
import { EventCard } from "@/components/events/EventCard";
import { FillPhoto } from "@/components/Photo";
import { ButtonLink, Container, PageHero } from "@/components/ui";
import { bannerFor, getCommunityPhotos } from "@/lib/content";
import { getUpcomingEvents } from "@/lib/events-data";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Community Events",
  description: "The Monthly ChaseCare Community Forum, community outreach, awareness and school programmes, health initiatives and volunteering in Ghana.",
};

export default async function EventsPage() {
  const [events, photos] = await Promise.all([getUpcomingEvents(), getCommunityPhotos()]);
  return (
    <>
      <PageHero
        image={await bannerFor("community")}
        eyebrow="Community"
        title="Community events"
        intro="Forums, outreach, awareness and school programmes, health initiatives and volunteering. Everyone is welcome."
        actions={<ButtonLink href="/community/monthly-forum">The Monthly Forum</ButtonLink>}
      />
      <Container className="py-14">
        <h2 className="text-3xl font-bold text-brand-900">Coming up</h2>
        {events.length ? (
          <ul className="mt-8 grid gap-4 lg:grid-cols-2">
            {events.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </ul>
        ) : (
          <p className="mt-6 text-muted">New events will be announced here soon.</p>
        )}
        {photos.length > 0 && (
          <section aria-labelledby="community-photos" className="mt-16">
            <h2 id="community-photos" className="text-3xl font-bold text-brand-900">
              Photos from our community
            </h2>
            <p className="mt-2 max-w-2xl text-muted">Moments from our autism awareness event and other community activities.</p>
            <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
              {photos.map((photo, i) => (
                <li
                  key={photo.src ?? i}
                  className={`relative overflow-hidden rounded-2xl bg-brand-50 ${i === 0 ? "col-span-2 aspect-[4/3] lg:aspect-auto" : "aspect-[4/5]"}`}
                >
                  <FillPhoto image={photo} sizes={i === 0 ? "(min-width: 1024px) 66vw, 100vw" : "(min-width: 1024px) 33vw, 50vw"} variant={i} className="transition duration-300 hover:scale-[1.03]" />
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="mt-12 rounded-3xl bg-brand-50 p-8">
          <h2 className="text-2xl font-bold text-brand-900">Want to volunteer or partner with us?</h2>
          <p className="mt-2 max-w-2xl">We work with schools, hospitals, churches, businesses and community groups. Tell us how you&apos;d like to get involved.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <ButtonLink href="/contact?topic=partnership" variant="secondary">
              Partner with us
            </ButtonLink>
            <ButtonLink href="/contact" variant="outline">
              Volunteer
            </ButtonLink>
          </div>
        </div>
      </Container>
    </>
  );
}
