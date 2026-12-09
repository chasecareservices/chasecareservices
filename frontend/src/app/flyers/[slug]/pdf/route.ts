import { NextResponse } from "next/server";
import { asFlyerData, flyerContact, getPublishedFlyer, siteOrigin } from "@/lib/flyer-data";
import { flyerPdf } from "@/lib/flyer-render";

/** A published flyer as an A4 PDF for printing. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const flyer = await getPublishedFlyer(slug);
  if (!flyer) return new NextResponse("Not found", { status: 404 });
  const bytes = await flyerPdf(asFlyerData(flyer), await flyerContact(siteOrigin(request)));
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${flyer.slug}-flyer.pdf"`,
      "Cache-Control": "public, max-age=300, s-maxage=3600",
    },
  });
}
