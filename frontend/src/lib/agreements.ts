/**
 * Service agreements: the wording is written once as a template with {{placeholders}};
 * each agreement fills them in and is then fixed (the family signs that exact text).
 */
export const AGREEMENT_PLACEHOLDERS = {
  organisation: "Our organisation's name",
  client_name: "The person receiving care",
  family_name: "The family member who signs and pays",
  start_date: "The date care starts",
  services: "The care to be provided (you write it for each client)",
  fees: "Fees and how to pay (you write it for each client)",
  date: "Today's date",
} as const;
export type AgreementValues = Record<keyof typeof AGREEMENT_PLACEHOLDERS, string>;

/** Fills in {{placeholders}}; unknown ones are left as they are so the office can spot them. */
export function fillAgreement(body: string, values: Partial<AgreementValues>): string {
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, key: string) => {
    const v = (values as Record<string, string | undefined>)[key];
    return v && v.trim() ? v.trim() : match;
  });
}

/** Placeholders still in the text (not filled in). */
export function unfilled(body: string): string[] {
  return [...new Set([...body.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]))];
}

export const AGREEMENT_STATUS = { draft: "Draft", sent: "Waiting for signature", signed: "Signed", void: "Void" } as const;
export type AgreementStatus = keyof typeof AGREEMENT_STATUS;

/** A date like 14 December 2026. */
export const longDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" });
