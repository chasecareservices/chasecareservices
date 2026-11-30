/** What every service page explains: how it works and what it costs. No server code: unit tested. */

type ServiceLike = { service_group: string; how_it_works?: string[] | null; pricing?: string | null };

/** Standard steps, used when a service has none of its own. */
export const DEFAULT_STEPS: Record<string, string[]> = {
  care: [
    "Tell us what you need: fill in the short form, call or WhatsApp us.",
    "Free care assessment: we talk with you and, where helpful, visit to understand the person's needs, routines and wishes.",
    "Your care plan and quote: we match a trained, checked caregiver and agree a written plan and a clear price with you.",
    "Care begins: with regular check-ins, reviews and updates, and changes whenever needs change.",
  ],
  partnership: [
    "Tell us what you need: fill in the short form, call or WhatsApp us. Organisations can also email us.",
    "We discuss the need with you and, where needed, with the hospital, school, therapist or family involved.",
    "We agree the support, the professionals involved, safeguarding arrangements and a clear price.",
    "Support begins, with agreed reporting and regular reviews.",
  ],
  diaspora: [
    "Tell us about your loved one: fill in the short form or WhatsApp us from wherever you live.",
    "We visit and assess your loved one in Ghana and talk it through with you by phone or video call.",
    "Your care plan and quote: an agreed plan, a matched caregiver and a clear price, with how you'll receive updates.",
    "Care begins, and we keep you informed with regular updates, photos where appropriate, and prompt calls if anything changes.",
  ],
  respite: [
    "Send us a respite enquiry with the dates you have in mind.",
    "We talk with you about the person's needs and, where needed, arrange an assessment.",
    "We confirm the dates, the care plan and the price.",
    "The stay or break begins, with a handover when it ends.",
  ],
};

/** Standard pricing wording, used when a service has none of its own. */
export const DEFAULT_PRICING: Record<string, string> = {
  care: "Every person's needs are different, so we give you a clear quote after a free, no-obligation assessment. You'll know the full cost before care begins, with no hidden charges.",
  partnership: "We give a clear quote once we understand the support needed. Organisations can ask about longer-term or group arrangements.",
  diaspora: "We give you a clear quote after a free assessment of your loved one's needs, so you know the full cost before care begins. You can pay from abroad.",
  respite: "The price depends on the length of the stay and the support needed. We confirm it with you before booking.",
};

export function serviceSteps(service: ServiceLike): string[] {
  const own = (service.how_it_works ?? []).map((s) => s.trim()).filter(Boolean);
  return own.length ? own : (DEFAULT_STEPS[service.service_group] ?? DEFAULT_STEPS.care);
}

export function servicePricing(service: ServiceLike): string {
  return service.pricing?.trim() || DEFAULT_PRICING[service.service_group] || DEFAULT_PRICING.care;
}

/** "Fill in the form: details." → ["Fill in the form", "details."] so the step's name can be shown in bold. */
export function splitStep(step: string): [string, string] {
  const i = step.indexOf(": ");
  if (i <= 0 || i >= 60) return [step, ""];
  const rest = step.slice(i + 2);
  return [step.slice(0, i), rest.charAt(0).toUpperCase() + rest.slice(1)];
}
