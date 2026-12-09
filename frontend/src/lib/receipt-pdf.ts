import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { METHODS, formatMoney, shortDate } from "@/lib/billing";
import { pdfSafe } from "@/lib/learn/certificate-pdf";

export type ReceiptData = {
  receipt_number: string;
  paid_on: string;
  amount: number;
  currency: string;
  method: string;
  reference: string | null;
  payer_name: string;
  client_name: string;
  bill: { number: string; description: string; amount: number; paid_amount: number; status: string } | null;
  voided: { reason: string } | null;
  org: { name: string; address: string | null; phone: string | null; email: string | null };
};

const PURPLE = rgb(0x3b / 255, 0x0a / 255, 0x5e / 255);
const ORANGE = rgb(0xf8 / 255, 0x9a / 255, 0x00 / 255);
const GREY = rgb(0.38, 0.36, 0.42);
const LIGHT = rgb(0.96, 0.94, 0.98);

let logoBytes: Promise<Buffer | null> | null = null;
const loadLogo = () => (logoBytes ??= readFile(path.join(process.cwd(), "public", "logo-512.png")).catch(() => null));

/** An A4 payment receipt with the organisation's logo and contact details. */
export async function receiptPdf(r: ReceiptData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Receipt ${r.receipt_number}`);
  pdf.setAuthor(r.org.name);
  const page = pdf.addPage([595.28, 841.89]);
  const { width: W, height: H } = page.getSize();
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const M = 56;
  const text = (t: string, x: number, y: number, size = 11, font = sans, color = PURPLE) => page.drawText(pdfSafe(t), { x, y, size, font, color });
  const right = (t: string, y: number, size = 11, font = sans, color = PURPLE) => {
    const s = pdfSafe(t);
    page.drawText(s, { x: W - M - font.widthOfTextAtSize(s, size), y, size, font, color });
  };

  // Header: logo, organisation and contact details
  page.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: ORANGE });
  const logo = await loadLogo();
  let textX = M;
  if (logo) {
    const img = await pdf.embedPng(logo);
    page.drawImage(img, { x: M, y: H - 128, width: 80, height: 80 });
    textX = M + 96;
  }
  text(r.org.name, textX, H - 70, 18, bold);
  let y = H - 88;
  for (const line of [r.org.address, r.org.phone ? `Tel: ${r.org.phone}` : null, r.org.email].filter(Boolean) as string[]) {
    for (const part of line.split(/\n/)) {
      text(part.trim(), textX, y, 10, sans, GREY);
      y -= 14;
    }
  }

  right("RECEIPT", H - 70, 24, bold);
  right(r.receipt_number, H - 92, 12, bold, ORANGE);
  right(`Date: ${shortDate(r.paid_on)}`, H - 108, 10, sans, GREY);

  y = Math.min(y, H - 140) - 20;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: ORANGE });

  // Who and what
  y -= 34;
  const row = (label: string, value: string) => {
    text(label, M, y, 10, sans, GREY);
    let v = pdfSafe(value);
    while (v.length > 3 && sans.widthOfTextAtSize(v, 12) > W - M * 2 - 150) v = `${v.slice(0, -4)}...`;
    page.drawText(v, { x: M + 150, y, size: 12, font: sans, color: PURPLE });
    y -= 22;
  };
  row("Received from", r.payer_name);
  row("For the care of", r.client_name);
  row("Payment method", METHODS[r.method as keyof typeof METHODS] ?? r.method);
  if (r.reference) row("Reference", r.reference);
  if (r.bill) row("Bill", `${r.bill.number}: ${r.bill.description}`);

  // Amount box
  y -= 16;
  page.drawRectangle({ x: M, y: y - 56, width: W - M * 2, height: 72, color: LIGHT });
  text("Amount received", M + 18, y - 14, 11, sans, GREY);
  const amount = formatMoney(r.amount, r.currency, true);
  page.drawText(amount, { x: W - M - 18 - bold.widthOfTextAtSize(amount, 26), y: y - 32, size: 26, font: bold, color: PURPLE });
  y -= 90;

  if (r.bill && !r.voided) {
    const left = Math.max(0, Math.round((r.bill.amount - r.bill.paid_amount) * 100) / 100);
    row("Bill total", formatMoney(r.bill.amount, r.currency, true));
    row("Paid on this bill so far", formatMoney(r.bill.paid_amount, r.currency, true));
    row("Left to pay", left === 0 ? "Nothing - paid in full" : formatMoney(left, r.currency, true));
  }

  // Footer
  text("Thank you. Please keep this receipt for your records.", M, 110, 11, bold);
  text("This receipt was produced electronically and is valid without a signature.", M, 92, 9, sans, GREY);
  text(`Receipt ${r.receipt_number}`, M, 60, 9, sans, GREY);
  page.drawRectangle({ x: 0, y: 0, width: W, height: 8, color: PURPLE });

  if (r.voided) {
    const mark = "VOID";
    page.drawText(mark, { x: W / 2 - 150, y: H / 2 - 120, size: 140, font: bold, color: rgb(0.85, 0.1, 0.1), opacity: 0.22, rotate: degrees(35) });
    text(`This payment was made void: ${r.voided.reason}`, M, 140, 11, bold, rgb(0.7, 0.1, 0.1));
  }

  return pdf.save();
}
