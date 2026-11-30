import { Section } from "@/components/ui";
import type { Testimonial } from "@/lib/content";

/** Quotes from families or learners. Only consented, published testimonials ever reach the website. */
export function Testimonials({ items, eyebrow = "Stories", title, tone = "white", max = 6 }: { items: Testimonial[]; eyebrow?: string; title: string; tone?: "white" | "tint"; max?: number }) {
  if (!items.length) return null;
  return (
    <Section eyebrow={eyebrow} title={title} tone={tone}>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {items.slice(0, max).map((t) => (
          <figure key={t.id} className={`rounded-2xl p-6 ${tone === "tint" ? "bg-white" : "bg-brand-50"}`}>
            <blockquote className="text-lg leading-relaxed text-ink">“{t.quote}”</blockquote>
            <figcaption className="mt-4 text-sm font-semibold text-brand-800">
              {t.author_name}
              {t.author_context && <span className="block font-normal text-muted">{t.author_context}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
    </Section>
  );
}
