import type { Metadata } from "next";
import { PostCard } from "@/components/cards";
import { NewsletterSignup } from "@/components/newsletter/NewsletterSignup";
import { ButtonLink, EmptyState, PageHero, Section } from "@/components/ui";
import { bannerFor, getPosts } from "@/lib/content";
import { CARERS_CORNER } from "@/lib/site-copy";

export const revalidate = 300;

export const metadata: Metadata = {
  title: CARERS_CORNER.title,
  description: `${CARERS_CORNER.tagline} ${CARERS_CORNER.intro}`,
};

export default async function CarersCornerPage() {
  const posts = await getPosts(CARERS_CORNER.category);
  return (
    <>
      <PageHero
        image={await bannerFor("carers-corner")}
        eyebrow="Community"
        title={CARERS_CORNER.title}
        intro={
          <>
            <span className="block text-xl font-semibold text-white">{CARERS_CORNER.tagline}</span>
            <span className="mt-3 block">{CARERS_CORNER.intro}</span>
          </>
        }
      />
      <Section>
        {posts.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        ) : (
          <EmptyState title="New conversations coming soon">The first articles are on their way — please check back.</EmptyState>
        )}
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl bg-brand-800 p-8 text-white">
            <h2 className="text-2xl font-bold">Join the conversation</h2>
            <p className="mt-2 text-brand-100">
              Share your experiences, your challenges and the little things you do to recharge. You can also suggest a topic
              or write for the Carer&apos;s Corner.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <ButtonLink href="/contact?subject=The%20Carer%27s%20Corner">Share your experience</ButtonLink>
              <ButtonLink href="/wellbeing" variant="light">
                The Wellbeing Hub
              </ButtonLink>
            </div>
          </div>
          <div className="rounded-3xl bg-brand-50 p-6 sm:p-8">
            <NewsletterSignup heading="Get new Carer's Corner articles by email" />
          </div>
        </div>
      </Section>
    </>
  );
}
