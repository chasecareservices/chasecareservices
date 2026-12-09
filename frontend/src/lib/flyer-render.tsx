import "server-only";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { PDFDocument } from "pdf-lib";
import {
  FLYER_SIZES,
  FLYER_THEMES,
  type FlyerSize,
  isFlyerTheme,
  flyerPageUrl,
} from "@/lib/flyers";
import { mediaUrl } from "@/lib/content";
import { dataUri, publicAsset } from "@/lib/public-asset";

export type FlyerData = {
  slug: string;
  headline: string;
  subheading: string | null;
  points: string[];
  call_to_action: string;
  photo_path: string | null;
  theme: string;
  /** An uploaded finished design (media library). Used instead of the ready-made layout. */
  design_path?: string | null;
};
export type FlyerContact = {
  phone: string | null;
  whatsapp: string | null;
  site: string;
  organisation: string;
};

async function photoSrc(photo: string | null, origin: string) {
  if (!photo) return null;
  if (photo.startsWith("/")) {
    const bytes = await publicAsset(photo, origin);
    return bytes
      ? dataUri(bytes, photo.endsWith(".png") ? "image/png" : "image/jpeg")
      : null;
  }
  return mediaUrl(photo); // media library: a public storage address
}

/** The uploaded design's bytes and type, or null if it can't be fetched. */
async function designBytes(path: string) {
  const url = mediaUrl(path);
  if (!url) return null;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return {
      bytes: new Uint8Array(await res.arrayBuffer()),
      type: path.endsWith(".png") ? "image/png" : "image/jpeg",
    };
  } catch {
    return null;
  }
}

const host = (site: string) =>
  site.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** The flyer as a PNG: square for social media, A4 for printing (with a QR code to its page). */
export async function flyerImage(
  f: FlyerData,
  size: FlyerSize,
  c: FlyerContact,
) {
  if (f.design_path) {
    // Your own design: served as it is, whatever size was asked for.
    const d = await designBytes(f.design_path);
    if (!d)
      return new Response("The flyer picture could not be loaded.", {
        status: 502,
      });
    return new Response(Buffer.from(d.bytes), {
      headers: {
        "Content-Type": d.type,
        "Cache-Control": "public, max-age=300, s-maxage=3600",
      },
    });
  }
  const { width: W, height: H } = FLYER_SIZES[size];
  const t = FLYER_THEMES[isFlyerTheme(f.theme) ? f.theme : "purple"];
  const [photo, logo] = await Promise.all([
    photoSrc(f.photo_path, c.site),
    publicAsset("/logo-512.png", c.site),
  ]);
  const qr =
    size === "a4"
      ? await QRCode.toDataURL(flyerPageUrl(c.site, f.slug), {
          margin: 1,
          width: 260,
          color: { dark: "#2e0a4d", light: "#ffffff" },
        })
      : null;
  const a4 = size === "a4";
  const pad = a4 ? 80 : 64;
  const headSize = f.headline.length > 34 ? (a4 ? 74 : 58) : a4 ? 92 : 72;
  // Make room for the words: the photo gets whatever height is left (within limits).
  const twoCol =
    !a4 && f.points.length > 2 && f.points.every((p) => p.length <= 24);
  const headLines = Math.min(
    3,
    Math.ceil(f.headline.length / (a4 ? 22 : headSize < 70 ? 26 : 20)),
  );
  const subLines = f.subheading
    ? Math.ceil(f.subheading.length / (a4 ? 56 : 58))
    : 0;
  const rows = twoCol
    ? Math.ceil(f.points.length / 2)
    : f.points.reduce((n, p) => n + (p.length > (a4 ? 50 : 52) ? 2 : 1), 0);
  const words =
    (a4 ? 64 : 44) +
    headLines * headSize * 1.08 +
    (subLines ? 18 + subLines * (a4 ? 36 : 30) * 1.35 : 0) +
    (rows ? (a4 ? 40 : 26) + rows * (a4 ? 58 : 50) : 0) +
    (a4 ? 380 : 210);
  const photoH = photo
    ? Math.round(Math.max(a4 ? 420 : 230, Math.min(a4 ? 720 : 470, H - words)))
    : 0;
  const contact = [
    c.phone ? `Call ${c.phone}` : null,
    c.whatsapp && c.whatsapp !== c.phone ? `WhatsApp ${c.whatsapp}` : null,
  ]
    .filter(Boolean)
    .join("   ·   ");

  return new ImageResponse(
    <div
      style={{
        width: W,
        height: H,
        display: "flex",
        flexDirection: "column",
        background: t.panel,
        fontFamily: "sans-serif",
      }}
    >
      {photo && (
        <div
          style={{
            width: W,
            height: photoH,
            display: "flex",
            position: "relative",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo}
            alt=""
            width={W}
            height={photoH}
            style={{ width: W, height: photoH, objectFit: "cover" }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 8,
              background: t.accent,
              display: "flex",
            }}
          />
        </div>
      )}
      {logo && (
        <div
          style={{
            position: "absolute",
            top: 36,
            left: 36,
            display: "flex",
            alignItems: "center",
            background: "#ffffff",
            borderRadius: 24,
            padding: "14px 22px 14px 14px",
            boxShadow: "0 6px 24px rgba(0,0,0,0.18)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={dataUri(logo, "image/png")}
            alt=""
            width={a4 ? 84 : 72}
            height={a4 ? 84 : 72}
          />
          <div
            style={{ display: "flex", flexDirection: "column", marginLeft: 12 }}
          >
            <div
              style={{
                fontSize: a4 ? 34 : 30,
                fontWeight: 700,
                letterSpacing: 6,
                color: "#3b0a5e",
              }}
            >
              CHASE
            </div>
            <div
              style={{
                fontSize: a4 ? 18 : 16,
                color: "#b86e00",
                letterSpacing: 1,
              }}
            >
              Care Services
            </div>
          </div>
        </div>
      )}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          padding: `${a4 ? 64 : 44}px ${pad}px ${a4 ? 56 : 40}px`,
          marginTop: photo ? 0 : 140,
        }}
      >
        <div
          style={{
            fontSize: headSize,
            fontWeight: 700,
            lineHeight: 1.05,
            color: t.text,
            display: "flex",
          }}
        >
          {f.headline}
        </div>
        {f.subheading && (
          <div
            style={{
              fontSize: a4 ? 36 : 30,
              lineHeight: 1.35,
              color: t.muted,
              marginTop: 18,
              display: "flex",
            }}
          >
            {f.subheading}
          </div>
        )}
        {f.points.length > 0 && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              marginTop: a4 ? 40 : 26,
            }}
          >
            {f.points.map((p) => (
              <div
                key={p}
                style={{
                  display: "flex",
                  alignItems: "center",
                  width: twoCol ? "50%" : "100%",
                  marginBottom: a4 ? 18 : 12,
                  paddingRight: 16,
                }}
              >
                <div
                  style={{
                    width: a4 ? 40 : 34,
                    height: a4 ? 40 : 34,
                    borderRadius: 999,
                    background: t.tick,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <svg
                    width={a4 ? 24 : 20}
                    height={a4 ? 24 : 20}
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      fill="none"
                      stroke={t.panel === "#ffffff" ? "#ffffff" : t.panel}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <div
                  style={{
                    fontSize: a4 ? 34 : 28,
                    color: t.text,
                    marginLeft: 16,
                    display: "flex",
                  }}
                >
                  {p}
                </div>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", flexGrow: 1 }} />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{ display: "flex", flexDirection: "column", flexShrink: 1 }}
          >
            <div
              style={{
                display: "flex",
                alignSelf: "flex-start",
                background: t.accent,
                color: t.accent === "#3b0a5e" ? "#ffffff" : "#1d0533",
                fontSize: a4 ? 36 : 30,
                fontWeight: 700,
                padding: a4 ? "18px 34px" : "14px 28px",
                borderRadius: 999,
              }}
            >
              {f.call_to_action}
            </div>
            {contact && (
              <div
                style={{
                  fontSize: a4 ? 32 : 28,
                  fontWeight: 700,
                  color: t.text,
                  marginTop: 18,
                  display: "flex",
                }}
              >
                {contact}
              </div>
            )}
            <div
              style={{
                fontSize: a4 ? 28 : 24,
                color: t.muted,
                marginTop: 8,
                display: "flex",
              }}
            >
              {host(c.site)}
            </div>
          </div>
          {qr && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                background: "#ffffff",
                padding: 14,
                borderRadius: 20,
                marginLeft: 24,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="" width={220} height={220} />
              <div
                style={{
                  fontSize: 20,
                  color: "#3b0a5e",
                  marginTop: 6,
                  display: "flex",
                }}
              >
                Scan for details
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    {
      width: W,
      height: H,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" },
    },
  );
}

/** The A4 flyer as a print-ready PDF (the A4 image on an A4 page). */
export async function flyerPdf(f: FlyerData, c: FlyerContact) {
  if (f.design_path) return designPdf(f, c);
  const png = new Uint8Array(
    await (await flyerImage(f, "a4", c)).arrayBuffer(),
  );
  const pdf = await PDFDocument.create();
  pdf.setTitle(f.headline);
  pdf.setAuthor(c.organisation);
  const page = pdf.addPage([595.28, 841.89]);
  const img = await pdf.embedPng(png);
  page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  return pdf.save();
}

/** Your own design on an A4 page, as large as it fits, centred on white. */
async function designPdf(f: FlyerData, c: FlyerContact) {
  const d = await designBytes(f.design_path!);
  if (!d) throw new Error("design not found");
  const pdf = await PDFDocument.create();
  pdf.setTitle(f.headline);
  pdf.setAuthor(c.organisation);
  const img =
    d.type === "image/png"
      ? await pdf.embedPng(d.bytes)
      : await pdf.embedJpg(d.bytes);
  // Landscape designs go on a landscape page.
  const [PW, PH] = img.width > img.height ? [841.89, 595.28] : [595.28, 841.89];
  const page = pdf.addPage([PW, PH]);
  const margin = 18;
  const scale = Math.min(
    (PW - 2 * margin) / img.width,
    (PH - 2 * margin) / img.height,
  );
  const w = img.width * scale;
  const h = img.height * scale;
  page.drawImage(img, {
    x: (PW - w) / 2,
    y: (PH - h) / 2,
    width: w,
    height: h,
  });
  return pdf.save();
}
