import Image from "next/image";
import Link from "next/link";
import {
  courseImage,
  mediaUrl,
  serviceCardImage,
  type Course,
  type Post,
  type Product,
  type Service,
} from "@/lib/content";
import { Badge } from "@/components/ui";
import { certificationLabel, formatMoney } from "@/lib/format";

export function ServiceCard({
  service,
  basePath,
}: {
  service: Service;
  basePath: string;
}) {
  const photo = serviceCardImage(service);
  return (
    <Link
      href={`${basePath}/${service.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-accent-300 hover:shadow-md"
    >
      {photo?.src && (
        <div className="relative aspect-[16/10] overflow-hidden">
          <Image
            src={photo.src}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition duration-500 group-hover:scale-105"
            style={photo.focus ? { objectPosition: photo.focus } : undefined}
          />
        </div>
      )}
      <div className="flex flex-1 flex-col p-6">
        {!photo && (
          <span
            aria-hidden="true"
            className="mb-4 h-1.5 w-10 rounded-full bg-accent-500"
          />
        )}
        <h3 className="text-lg font-semibold text-brand-900 group-hover:text-brand-700">
          {service.name}
        </h3>
        {service.summary && (
          <p className="mt-2 flex-1 text-muted">{service.summary}</p>
        )}
        <span className="mt-4 text-sm font-semibold text-brand-700">
          Learn more <span aria-hidden="true">→</span>
        </span>
      </div>
    </Link>
  );
}

export function CourseCard({ course }: { course: Course }) {
  const photo = courseImage(course);
  return (
    <Link
      href={`/academy/${course.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-accent-300 hover:shadow-md"
    >
      {photo?.src && (
        <div className="relative aspect-[16/10] overflow-hidden">
          <Image
            src={photo.src}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition duration-500 group-hover:scale-105"
            style={photo.focus ? { objectPosition: photo.focus } : undefined}
          />
        </div>
      )}
      <div className="flex flex-1 flex-col p-6">
      <div className="mb-3 flex flex-wrap gap-2">
        {course.is_signature && <Badge tone="accent">Signature course</Badge>}
        <Badge>{certificationLabel(course.certification_type)}</Badge>
      </div>
      <h3 className="text-lg font-semibold text-brand-900 group-hover:text-brand-700">
        {course.title}
      </h3>
      {course.summary && (
        <p className="mt-2 flex-1 text-muted">{course.summary}</p>
      )}
      <dl className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {course.duration_text && (
          <div>
            <dt className="sr-only">Duration</dt>
            <dd>{course.duration_text}</dd>
          </div>
        )}
        {course.fee_amount != null && (
          <div>
            <dt className="sr-only">Fee</dt>
            <dd>{formatMoney(course.fee_amount, course.fee_currency)}</dd>
          </div>
        )}
      </dl>
      </div>
    </Link>
  );
}

export function PostCard({ post }: { post: Post }) {
  return (
    <Link
      href={`/journal/${post.slug}`}
      className="group flex h-full flex-col rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      {post.category && (
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-accent-600">
          {post.category.name}
        </p>
      )}
      <h3 className="text-lg font-semibold text-brand-900 group-hover:text-brand-700">
        {post.title}
      </h3>
      {post.excerpt && <p className="mt-2 flex-1 text-muted">{post.excerpt}</p>}
      {post.published_at && (
        <time dateTime={post.published_at} className="mt-4 text-sm text-muted">
          {new Intl.DateTimeFormat("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
          }).format(new Date(post.published_at))}
        </time>
      )}
    </Link>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const photo = mediaUrl(product.image_paths?.[0]);
  const hasOptions = Array.isArray(product.variants) && product.variants.length > 0;
  return (
    <Link
      href={`/shop/${product.slug}`}
      className="group flex h-full flex-col rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <div className="relative mb-4 aspect-[4/3] overflow-hidden rounded-xl bg-brand-50">
        {photo ? (
          <Image src={photo} alt={product.name} fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-contain p-2" />
        ) : (
          <Image src="/brand/chase-care-hero.jpg" alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        )}
      </div>
      <h3 className="text-lg font-semibold text-brand-900 group-hover:text-brand-700">{product.name}</h3>
      {product.description && <p className="mt-2 line-clamp-3 flex-1 text-muted">{product.description}</p>}
      <p className="mt-4 font-semibold text-brand-800">
        {product.price_amount != null ? (hasOptions ? "From " : "") + formatMoney(product.price_amount, product.price_currency) : "Price on request"}
      </p>
      {product.is_available ? (
        <span className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-accent-500 px-5 text-sm font-semibold text-brand-950 group-hover:bg-accent-400">
          {hasOptions ? "Choose options" : "Order"} <span aria-hidden="true">&nbsp;→</span>
        </span>
      ) : (
        <p className="mt-1 text-sm text-muted">Currently unavailable</p>
      )}
    </Link>
  );
}
