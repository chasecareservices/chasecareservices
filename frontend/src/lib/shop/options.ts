/**
 * Product options (stored in products.variants), e.g. for ID cards:
 *
 *   Card type: Caregiver ID, Student ID, Volunteer ID, Staff ID +10
 *   Lanyard: None, Purple +15, Orange +15
 *   Name to print on the card: [text]
 *
 * One option per line: the option's name, a colon, then the choices separated by commas.
 * "+15" after a choice adds that amount to the price. "[text]" means the customer types the answer.
 */
export type ProductOption =
  | { name: string; type: "choice"; choices: { label: string; extra: number }[] }
  | { name: string; type: "text" };

const MAX_OPTIONS = 10;
const MAX_CHOICES = 30;

function cleanName(s: string) {
  return s.replace(/\s+/g, " ").trim().slice(0, 80);
}

/** The dashboard's text → stored options. Lines that don't fit the pattern are ignored. */
export function parseOptions(text: string): ProductOption[] {
  const out: ProductOption[] = [];
  for (const line of text.split("\n")) {
    const i = line.indexOf(":");
    if (i < 1) continue;
    const name = cleanName(line.slice(0, i));
    const rest = line.slice(i + 1).trim();
    if (!name || !rest) continue;
    if (/^\[\s*text\s*\]$/i.test(rest)) {
      out.push({ name, type: "text" });
    } else {
      const choices = rest
        .split(",")
        .map((c) => {
          const m = c.trim().match(/^(.*?)\s*\+\s*(\d+(?:\.\d{1,2})?)\s*$/);
          return { label: cleanName(m ? m[1] : c), extra: m ? Number(m[2]) : 0 };
        })
        .filter((c) => c.label)
        .slice(0, MAX_CHOICES);
      if (choices.length) out.push({ name, type: "choice", choices });
    }
    if (out.length >= MAX_OPTIONS) break;
  }
  return out;
}

/** Stored options → the dashboard's text. */
export function formatOptions(value: unknown): string {
  return normaliseOptions(value)
    .map((o) =>
      o.type === "text" ? `${o.name}: [text]` : `${o.name}: ${o.choices.map((c) => (c.extra ? `${c.label} +${c.extra}` : c.label)).join(", ")}`,
    )
    .join("\n");
}

/** Whatever is in the database → options. Older products stored a plain list (e.g. sizes). */
export function normaliseOptions(value: unknown): ProductOption[] {
  if (!Array.isArray(value) || !value.length) return [];
  if (value.every((v) => typeof v === "string")) {
    return [{ name: "Option", type: "choice", choices: (value as string[]).map((label) => ({ label: cleanName(label), extra: 0 })).filter((c) => c.label) }];
  }
  const out: ProductOption[] = [];
  for (const v of value) {
    if (!v || typeof v !== "object") continue;
    const o = v as { name?: unknown; type?: unknown; choices?: unknown };
    const name = typeof o.name === "string" ? cleanName(o.name) : "";
    if (!name) continue;
    if (o.type === "text") out.push({ name, type: "text" });
    else if (Array.isArray(o.choices)) {
      const choices = o.choices
        .map((c) => (c && typeof c === "object" ? (c as { label?: unknown; extra?: unknown }) : null))
        .filter((c): c is { label?: unknown; extra?: unknown } => !!c && typeof c.label === "string" && !!cleanName(c.label))
        .map((c) => ({ label: cleanName(c.label as string), extra: typeof c.extra === "number" && c.extra > 0 ? c.extra : 0 }));
      if (choices.length) out.push({ name, type: "choice", choices });
    }
  }
  return out;
}

/** Price of one item with the chosen options, or null when the product has no price. */
export function unitPrice(base: number | null, options: ProductOption[], selected: Record<string, string>): number | null {
  if (base == null) return null;
  let total = base;
  for (const o of options) {
    if (o.type !== "choice") continue;
    total += o.choices.find((c) => c.label === selected[o.name])?.extra ?? 0;
  }
  return Math.round(total * 100) / 100;
}
