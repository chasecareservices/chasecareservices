/** Wording and checks for Academy course registrations. No server code: unit tested. */

export const LEARNER_TYPES = [
  { value: "individual", label: "Myself", hint: "I want to train as a carer or for my own development" },
  { value: "parent", label: "A parent or family carer", hint: "Caring for a child or relative at home" },
  { value: "student", label: "A student or SHS graduate", hint: "Starting a career in care" },
  { value: "professional", label: "A care or health professional", hint: "CPD or extra skills for my work" },
  { value: "organisation", label: "An organisation", hint: "Registering a group of staff or members" },
] as const;

/** Professions a course can be limited to (Care Beyond Care: health workers and teachers). */
export const PROFESSIONS = [
  { value: "health_worker", label: "A professional health worker", hint: "e.g. nurse, midwife, doctor, physiotherapist, health assistant" },
  { value: "teacher", label: "A teacher by profession", hint: "e.g. classroom, special-needs or early-years teacher" },
] as const;

export const professionLabel = (v: string | null | undefined) => PROFESSIONS.find((p) => p.value === v)?.label ?? null;

/** "Only for professional health workers and teachers", or null when the course is open to all. */
export function eligibilityText(professions: readonly string[] | null | undefined): string | null {
  const names = (professions ?? []).map((p) => (p === "health_worker" ? "professional health workers" : p === "teacher" ? "teachers" : null)).filter(Boolean);
  return names.length ? `Only for ${names.join(" and ")}` : null;
}

export const ATTEND_MODES = [
  { value: "in_person", label: "In person" },
  { value: "online", label: "Online" },
  { value: "either", label: "Either is fine" },
] as const;

export const REGISTRATION_STATUSES = [
  { value: "new", label: "New", tone: "accent" },
  { value: "contacted", label: "Contacted", tone: "brand" },
  { value: "waitlist", label: "Waiting list", tone: "brand" },
  { value: "enrolled", label: "Enrolled", tone: "green" },
  { value: "cancelled", label: "Cancelled", tone: "gray" },
] as const;

export type LearnerType = (typeof LEARNER_TYPES)[number]["value"];
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number]["value"];

const find = <T extends { value: string; label: string }>(list: readonly T[], v: string | null | undefined) => list.find((x) => x.value === v);

export const learnerTypeLabel = (v: string | null | undefined) => find(LEARNER_TYPES, v)?.label ?? "Myself";
export const attendModeLabel = (v: string | null | undefined) => find(ATTEND_MODES, v)?.label ?? "Either is fine";
export const statusLabel = (v: string | null | undefined) => find(REGISTRATION_STATUSES, v)?.label ?? "New";
export const isLearnerType = (v: unknown): v is LearnerType => typeof v === "string" && LEARNER_TYPES.some((t) => t.value === v);
export const isRegistrationStatus = (v: unknown): v is RegistrationStatus => typeof v === "string" && REGISTRATION_STATUSES.some((t) => t.value === v);

/** The ways a course can be attended, given how it is delivered. */
export function attendOptions(deliveryMode: string) {
  if (deliveryMode === "in_person") return ATTEND_MODES.filter((m) => m.value === "in_person");
  if (deliveryMode === "online") return ATTEND_MODES.filter((m) => m.value === "online");
  return [...ATTEND_MODES];
}

/** A plain-English message for an error from register_for_course(). */
export function courseRegistrationError(code: string | undefined, message: string | undefined): string {
  switch (code) {
    case "P0002":
      // A date that is no longer available has its own message; otherwise the whole course is closed.
      return message?.includes("date")
        ? message
        : "Sorry, this course isn't open for registration at the moment. Please contact us and we'll let you know about the next intake.";
    case "53400":
      return message ?? "Sorry, that date is full. Please choose another date.";
    case "23505":
      return "You're already registered for this course with that email address. We'll be in touch soon.";
    case "22023":
    case "54000":
      return message ?? "Please check your details.";
    case "23514":
      return "Please check your email address and try again.";
    default:
      return "Sorry, something went wrong sending your registration. Please try again, or call or WhatsApp us.";
  }
}
