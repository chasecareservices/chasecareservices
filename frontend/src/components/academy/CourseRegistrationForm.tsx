"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { confirmCourseRegistration } from "@/app/(site)/academy/register-actions";
import {
  ConsentCheckbox,
  Field,
  FormStatus,
  Honeypot,
  SubmitButton,
  formValue,
  inputClass,
} from "@/components/forms/fields";
import {
  LEARNER_TYPES,
  PROFESSIONS,
  eligibilityText,
  attendOptions,
  courseRegistrationError,
  type LearnerType,
} from "@/lib/course-registrations";
import { DELIVERY_LABEL, placesLabel, sessionDates } from "@/lib/course-sessions";
import { getBrowserClient } from "@/lib/supabase/client";

export type CourseDate = {
  id: string;
  starts_on: string;
  ends_on: string | null;
  time_text: string | null;
  location: string | null;
  delivery: string;
  places_left: number | null;
};

type Props = {
  course: { id: string; slug: string; title: string; delivery_mode: string; eligible_professions?: string[] };
  initialType?: LearnerType;
  dates?: CourseDate[];
  initialDate?: string;
  /** Came from "Join the waiting list" on a full date. */
  waitlist?: boolean;
};

/** Register for one Academy course. */
export function CourseRegistrationForm({ course, initialType = "individual", dates = [], initialDate, waitlist = false }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<LearnerType>(initialType);
  const [done, setDone] = useState<null | { first: string; email: boolean; date: string | null }>(null);
  const open = (d: CourseDate) => d.places_left === null || d.places_left > 0;
  const [date, setDate] = useState<string>(() => (initialDate && dates.some((d) => d.id === initialDate && open(d)) ? initialDate : ""));
  const modes = attendOptions(course.delivery_mode);
  const doneRef = useRef<HTMLDivElement>(null);
  // Bring the confirmation into view (and to screen readers) once the form is replaced.
  useEffect(() => {
    if (!done) return;
    doneRef.current?.scrollIntoView({ block: "center" });
    doneRef.current?.focus();
  }, [done]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = formValue(form, "email");
    const phone = formValue(form, "phone");
    if (!email && !phone)
      return setError(
        "Please give us an email address or a phone number, so we can confirm your place.",
      );
    const people =
      kind === "organisation"
        ? Number(formValue(form, "group_size") || "1")
        : 1;
    const limited = course.eligible_professions?.length ? course.eligible_professions : null;
    const profession = formValue(form, "profession");
    if (limited && !limited.includes(profession))
      return setError(`${eligibilityText(limited)}. Please tell us which you are.`);
    if (!Number.isInteger(people) || people < 1 || people > 200)
      return setError("Enter how many people you're registering (1 to 200).");
    setPending(true);
    setError(null);
    try {
      const name = formValue(form, "full_name");
      const { data, error: err } = await getBrowserClient().rpc(
        "register_for_course",
        {
          course: course.id,
          full_name: name,
          consent_given: form.get("consent") === "on",
          email: email || undefined,
          phone: phone || undefined,
          whatsapp: form.get("whatsapp") === "on",
          attend_mode:
            modes.length === 1
              ? modes[0].value
              : formValue(form, "attend_mode") || "either",
          learner_type: kind,
          organisation:
            kind === "organisation"
              ? formValue(form, "organisation") || undefined
              : undefined,
          group_size: people,
          location: formValue(form, "location") || undefined,
          needs: formValue(form, "needs") || undefined,
          website: formValue(form, "website") || undefined,
          session: date || undefined,
          profession: profession || undefined,
        },
      );
      if (err) setError(courseRegistrationError(err.code, err.message));
      else {
        if (typeof data === "string")
          await confirmCourseRegistration(data).catch(() => undefined);
        const chosen = dates.find((d) => d.id === date);
        setDone({ first: name.split(/\s+/)[0] ?? "", email: !!email, date: chosen ? sessionDates(chosen.starts_on, chosen.ends_on) : null });
      }
    } catch {
      setError(
        "Sorry, we couldn't reach our server. Please check your connection and try again.",
      );
    }
    setPending(false);
  }

  if (done) {
    return (
      <div
        ref={doneRef}
        tabIndex={-1}
        role="status"
        className="rounded-3xl border focus:outline-none border-brand-100 bg-brand-50 p-8 text-center"
      >
        <p
          aria-hidden="true"
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent-500 text-2xl font-bold text-brand-950"
        >
          ✓
        </p>
        <h2 className="text-2xl font-bold text-brand-900">
          Thank you{done.first ? `, ${done.first}` : ""}. You&apos;re
          registered!
        </h2>
        <p className="mt-3 text-muted">
          We&apos;ve received your registration for {course.title}
          {done.date ? <> on <strong className="text-brand-900">{done.date}</strong></> : null}.
        </p>
        <ol className="mx-auto mt-6 max-w-md space-y-2 text-left text-sm text-ink">
          {done.email && (
            <li>
              1. We&apos;ve emailed you a confirmation. Check your spam folder
              if you can&apos;t see it.
            </li>
          )}
          <li>
            {done.email ? "2" : "1"}. Someone from the ChaseCare Academy will
            contact you within two working days to confirm the dates, the fee
            and how to pay.
          </li>
          <li>
            {done.email ? "3" : "2"}. For online courses, you&apos;ll then get
            an email to set up your learning account.
          </li>
        </ol>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/academy"
            className="inline-flex min-h-12 items-center rounded-full border-2 border-brand-800 px-6 font-semibold text-brand-800 hover:bg-brand-50"
          >
            Back to the Academy
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="relative space-y-6" noValidate={false}>
      <Honeypot />

      {dates.length > 0 && (
        <fieldset>
          <legend className="text-sm font-semibold text-brand-900">Choose a date</legend>
          {waitlist && (
            <p className="mt-1 rounded-xl bg-accent-50 p-3 text-sm text-ink">
              That date is full. Choose another date below, or &ldquo;Any date&rdquo; and we&apos;ll put you on the waiting list and contact you if a place comes up.
            </p>
          )}
          <div className="mt-2 grid gap-2">
            {dates.map((d) => {
              const left = placesLabel(d.places_left);
              const isOpen = open(d);
              return (
                <label
                  key={d.id}
                  className={`flex min-h-12 items-start gap-3 rounded-xl border px-4 py-3 ${isOpen ? "cursor-pointer border-brand-100 bg-white has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50" : "cursor-not-allowed border-gray-200 bg-gray-50 text-muted"}`}
                >
                  <input type="radio" name="session" value={d.id} disabled={!isOpen} checked={date === d.id} onChange={() => setDate(d.id)} className="mt-0.5 h-5 w-5 flex-none accent-brand-800" />
                  <span>
                    <span className="block font-semibold text-brand-900">{sessionDates(d.starts_on, d.ends_on)}</span>
                    <span className="block text-xs text-muted">{[d.time_text, DELIVERY_LABEL[d.delivery], d.location].filter(Boolean).join(" · ")}</span>
                    {left && <span className={`block text-xs font-semibold ${isOpen ? "text-green-800" : "text-red-800"}`}>{left}</span>}
                  </span>
                </label>
              );
            })}
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-brand-100 bg-white px-4 py-3 has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50">
              <input type="radio" name="session" value="" checked={date === ""} onChange={() => setDate("")} className="h-5 w-5 flex-none accent-brand-800" />
              <span>
                <span className="block font-semibold text-brand-900">Any date / not sure yet</span>
                <span className="block text-xs text-muted">We&apos;ll contact you about the dates that suit you{waitlist ? ", or a place on the waiting list" : ""}.</span>
              </span>
            </label>
          </div>
        </fieldset>
      )}

      {course.eligible_professions?.length ? (
        <fieldset>
          <legend className="text-sm font-semibold text-brand-900">
            {eligibilityText(course.eligible_professions)}. I am{" "}
            <span className="text-accent-700" aria-hidden="true">
              *
            </span>
          </legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {PROFESSIONS.filter((p) => course.eligible_professions?.includes(p.value)).map((p) => (
              <label
                key={p.value}
                className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-brand-100 bg-white px-4 py-3 has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-400"
              >
                <input type="radio" name="profession" value={p.value} required className="mt-1 h-5 w-5 accent-brand-800" />
                <span>
                  <span className="block font-medium text-brand-900">{p.label}</span>
                  <span className="block text-sm text-muted">{p.hint}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">We may ask for proof of your profession, such as your registration or staff ID, before your place is confirmed.</p>
        </fieldset>
      ) : null}

      <fieldset>
        <legend className="text-sm font-semibold text-brand-900">
          I&apos;m registering as{" "}
          <span className="text-accent-700" aria-hidden="true">
            *
          </span>
        </legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {LEARNER_TYPES.map((t) => (
            <label
              key={t.value}
              className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-brand-100 bg-white px-4 py-3 has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-400"
            >
              <input
                type="radio"
                name="learner_type"
                value={t.value}
                checked={kind === t.value}
                onChange={() => setKind(t.value)}
                className="mt-0.5 h-5 w-5 flex-none accent-brand-800"
              />
              <span>
                <span className="block font-semibold text-brand-900">
                  {t.label}
                </span>
                <span className="block text-xs text-muted">{t.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "organisation" && (
        <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
          <Field label="Organisation name" htmlFor="organisation" required>
            <input
              id="organisation"
              name="organisation"
              required
              maxLength={200}
              autoComplete="organization"
              className={inputClass}
            />
          </Field>
          <Field label="How many people?" htmlFor="group_size" required>
            <input
              id="group_size"
              name="group_size"
              type="number"
              inputMode="numeric"
              min={1}
              max={200}
              defaultValue={2}
              required
              className={inputClass}
            />
          </Field>
        </div>
      )}

      <Field
        label={
          kind === "organisation" ? "Contact person's full name" : "Full name"
        }
        htmlFor="full_name"
        required
      >
        <input
          id="full_name"
          name="full_name"
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          className={inputClass}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Phone" htmlFor="phone" hint="Email or phone is required">
          <input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={40}
            className={inputClass}
          />
        </Field>
        <Field
          label="Email"
          htmlFor="email"
          hint="For your confirmation and course login"
        >
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            className={inputClass}
          />
        </Field>
      </div>
      <label className="-mt-2 flex items-center gap-3 text-sm text-ink">
        <input
          name="whatsapp"
          type="checkbox"
          className="h-5 w-5 flex-none rounded border-brand-300 accent-brand-800"
        />
        This phone number is on WhatsApp
      </label>
      <Field
        label="Town or city, and country"
        htmlFor="location"
        hint="For example: Kumasi, Ghana. Helps us plan in-person classes."
      >
        <input
          id="location"
          name="location"
          maxLength={120}
          autoComplete="address-level2"
          className={inputClass}
        />
      </Field>

      {modes.length > 1 ? (
        <fieldset>
          <legend className="text-sm font-semibold text-brand-900">
            How would you like to attend?
          </legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {modes.map((m) => (
              <label
                key={m.value}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-brand-100 bg-white px-4 has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50"
              >
                <input
                  type="radio"
                  name="attend_mode"
                  value={m.value}
                  defaultChecked={m.value === "either"}
                  className="h-5 w-5 accent-brand-800"
                />
                {m.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900">
          This course is taught{" "}
          <strong>
            {modes[0].value === "online" ? "online" : "in person"}
          </strong>
          .
        </p>
      )}

      <Field
        label="Anything we should know?"
        htmlFor="needs"
        hint="Optional: access needs, preferred dates, or a question for us"
      >
        <textarea
          id="needs"
          name="needs"
          rows={3}
          maxLength={1000}
          className={inputClass}
        />
      </Field>

      <ConsentCheckbox />
      <FormStatus error={error} />
      <SubmitButton pending={pending}>Register for this course</SubmitButton>
      <p className="text-xs text-muted">
        Registering is free. We&apos;ll confirm your place and send payment
        details before the course starts.
      </p>
    </form>
  );
}
