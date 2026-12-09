import { NextResponse } from "next/server";
import { asFlyerData, flyerContact, getPublishedFlyer, siteOrigin } from "@/lib/flyer-data";
import { isFlyerSize } from "@/lib/flyers";
import { flyerImage } from "@/lib/flyer-render";

/** A published flyer as a PNG: ?size=square (default) or a4. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const flyer = await getPublishedFlyer(slug);
  if (!flyer) return new NextResponse("Not found", { status: 404 });
  const size = new URL(request.url).searchParams.get("size");
  const site = siteOrigin(request);
  return flyerImage(asFlyerData(flyer), isFlyerSize(size) ? size : "square", await flyerContact(site));
}
