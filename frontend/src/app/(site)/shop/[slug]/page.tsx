import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductOrderForm } from "@/components/shop/ProductOrderForm";
import { Container } from "@/components/ui";
import { getProduct, getSiteSettings, mediaUrl } from "@/lib/content";
import { formatMoney, paragraphs } from "@/lib/format";
import { normaliseOptions } from "@/lib/shop/options";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Shop" };
  return { title: `${product.name} | Shop`, description: product.description ?? undefined };
}

export default async function ProductPage({ params }: Props) {
  const [product, settings] = await Promise.all([getProduct((await params).slug), getSiteSettings()]);
  if (!product) notFound();
  const photos = (product.image_paths ?? []).map((p) => mediaUrl(p)).filter((u): u is string => !!u);
  const options = normaliseOptions(product.variants);

  return (
    <Container className="py-10 sm:py-14">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
        <Link href="/shop" className="font-medium text-brand-700 hover:underline">
          ← Back to the shop
        </Link>
      </nav>
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="space-y-4">
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-brand-50">
            {photos[0] ? (
              <Image src={photos[0]} alt={product.name} fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-contain p-4" />
            ) : (
              <Image src="/brand/chase-care-hero.jpg" alt="" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
            )}
          </div>
          {photos.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {photos.slice(1, 5).map((src) => (
                <div key={src} className="relative aspect-square overflow-hidden rounded-xl bg-brand-50">
                  <Image src={src} alt="" fill sizes="25vw" className="object-contain p-1" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h1 className="text-3xl font-bold text-brand-900 sm:text-4xl">{product.name}</h1>
          <p className="mt-3 text-xl font-semibold text-brand-800">
            {product.price_amount != null ? formatMoney(product.price_amount, product.price_currency) : "Price on request"}
          </p>
          {product.description && (
            <div className="mt-4 space-y-3 text-[1.0625rem] leading-relaxed text-ink">
              {paragraphs(product.description).map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          )}
          <div className="mt-8 rounded-3xl border border-brand-100 bg-white p-6 shadow-sm">
            {product.is_available ? (
              <ProductOrderForm
                product={{ name: product.name, slug: product.slug, price: product.price_amount, currency: product.price_currency }}
                options={options}
                whatsapp={settings.whatsapp_number}
              />
            ) : (
              <p className="text-muted">
                This item is currently unavailable.{" "}
                <Link href={`/contact?topic=contact&subject=${encodeURIComponent(`Shop: ${product.name}`)}`} className="font-semibold text-brand-700 underline">
                  Ask us when it will be back
                </Link>
                .
              </p>
            )}
          </div>
        </div>
      </div>
    </Container>
  );
}
