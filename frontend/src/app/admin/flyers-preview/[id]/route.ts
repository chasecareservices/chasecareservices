import { NextResponse } from "next/server";
import { getSession } from "@/lib/admin/session";
import {
  FLYER_COLUMNS,
  asFlyerData,
  flyerContact,
  siteOrigin,
} from "@/lib/flyer-data";
import { isFlyerSize } from "@/lib/flyers";
import { flyerImage, flyerPdf } from "@/lib/flyer-render";

/** Staff preview and download of any flyer, published or not: ?size=square|a4, or ?pdf=1. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getSession();
  if (session.kind === "signed-out")
    return NextResponse.redirect(
      new URL("/admin/login?next=/admin/flyers", request.url),
    );
  if (!/^[0-9a-f-]{36}$/.test(id))
    return new NextResponse("Not found", { status: 404 });
  const { data: flyer } = await session.supabase
    .from("flyers")
    .select(FLYER_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (!flyer) return new NextResponse("Not found", { status: 404 });
  const q = new URL(request.url).searchParams;
  const contact = await flyerContact(siteOrigin(request));
  if (q.get("pdf") === "1") {
    const bytes = await flyerPdf(asFlyerData(flyer), contact);
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${flyer.slug}-flyer.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  }
  const size = q.get("size");
  const res = await flyerImage(
    asFlyerData(flyer),
    isFlyerSize(size) ? size : "square",
    contact,
  );
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "private, no-store");
  const ext = flyer.design_path?.endsWith(".jpg") ? "jpg" : "png";
  if (q.get("download") === "1")
    headers.set(
      "Content-Disposition",
      `attachment; filename="${flyer.slug}${flyer.design_path ? "" : `-${isFlyerSize(size) ? size : "square"}`}.${ext}"`,
    );
  return new NextResponse(res.body, { status: res.status, headers });
}
