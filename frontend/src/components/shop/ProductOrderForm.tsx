"use client";

import { useState, type FormEvent } from "react";
import {
  ConsentCheckbox,
  Field,
  FormStatus,
  Honeypot,
  SubmitButton,
  ThankYou,
  formValue,
  inputClass,
  submitEnquiry,
} from "@/components/forms/fields";
import { formatMoney, whatsappLink } from "@/lib/format";
import { unitPrice, type ProductOption } from "@/lib/shop/options";

type Props = {
  product: { name: string; slug: string; price: number | null; currency: string };
  options: ProductOption[];
  whatsapp: string | null;
};

/**
 * Pick the options (card type, lanyard…), the quantity and send an order request. It arrives in
 * the dashboard's Enquiries inbox; the office confirms the price, payment and delivery.
 */
export function ProductOrderForm({ product, options, whatsapp }: Props) {
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(options.map((o) => [o.name, o.type === "choice" ? o.choices[0].label : ""])),
  );
  const [quantity, setQuantity] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const each = unitPrice(product.price, options, selected);
  const total = each == null ? null : Math.round(each * quantity * 100) / 100;
  const money = (n: number) => formatMoney(n, product.currency);

  const summaryLines = [
    `Item: ${product.name}`,
    ...options.map((o) => `${o.name}: ${selected[o.name] || "—"}`),
    `Quantity: ${quantity}`,
    total != null ? `Estimated total: ${money(total)}` : "Price: on request",
  ];

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = formValue(form, "email");
    const phone = formValue(form, "phone");
    if (!email && !phone) {
      setError("Please give us an email address or a phone number so we can confirm your order.");
      return;
    }
    const missing = options.find((o) => o.type === "text" && !selected[o.name]?.trim());
    if (missing) {
      setError(`Please fill in "${missing.name}".`);
      return;
    }
    setPending(true);
    setError(null);
    const notes = formValue(form, "notes");
    const err = await submitEnquiry({
      enquiry_type: "contact",
      full_name: formValue(form, "full_name"),
      email,
      phone,
      subject: `Shop order: ${product.name}`.slice(0, 200),
      message: [...summaryLines, ...(notes ? ["", `Notes: ${notes}`] : [])].join("\n").slice(0, 5000),
      payload: {
        shop_order: product.slug,
        options: selected,
        quantity: String(quantity),
        ...(total != null ? { estimated_total: money(total) } : {}),
      },
      website: formValue(form, "website"),
    });
    setPending(false);
    if (err) setError(err);
    else setDone(true);
  }

  if (done) {
    return (
      <ThankYou title="Thank you — your order request has been sent">
        We&apos;ll contact you to confirm the details, the price, payment and when your order will be ready.
      </ThankYou>
    );
  }

  return (
    <form onSubmit={onSubmit} className="relative space-y-6">
      <Honeypot />
      <h2 className="text-xl font-bold text-brand-900">Choose your options</h2>

      {options.map((o) =>
        o.type === "choice" ? (
          <fieldset key={o.name}>
            <legend className="mb-2 font-semibold text-brand-900">{o.name}</legend>
            <div className="flex flex-wrap gap-2">
              {o.choices.map((c) => {
                const checked = selected[o.name] === c.label;
                return (
                  <label
                    key={c.label}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-4 py-2 text-[0.9375rem] font-medium transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
                      checked ? "border-brand-700 bg-brand-700 text-white" : "border-brand-100 bg-white text-brand-900 hover:border-brand-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`option-${o.name}`}
                      value={c.label}
                      checked={checked}
                      onChange={() => setSelected((s) => ({ ...s, [o.name]: c.label }))}
                      className="sr-only"
                    />
                    {c.label}
                    {c.extra > 0 && product.price != null && (
                      <span className={checked ? "text-accent-200" : "text-muted"}>+{money(c.extra)}</span>
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : (
          <Field key={o.name} label={o.name} htmlFor={`option-${o.name}`} required>
            <input
              id={`option-${o.name}`}
              value={selected[o.name] ?? ""}
              onChange={(e) => setSelected((s) => ({ ...s, [o.name]: e.target.value }))}
              required
              maxLength={200}
              className={inputClass}
            />
          </Field>
        ),
      )}

      <fieldset>
        <legend className="mb-2 font-semibold text-brand-900">Quantity</legend>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-brand-100 text-xl font-bold text-brand-900 hover:border-brand-300"
            aria-label="One fewer"
          >
            −
          </button>
          <input
            type="number"
            min={1}
            max={500}
            value={quantity}
            onChange={(e) => setQuantity(Math.min(500, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
            aria-label="Quantity"
            className={`${inputClass} w-24 text-center`}
          />
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(500, q + 1))}
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-brand-100 text-xl font-bold text-brand-900 hover:border-brand-300"
            aria-label="One more"
          >
            +
          </button>
        </div>
      </fieldset>

      <div className="rounded-2xl bg-brand-50 p-4" aria-live="polite">
        {total != null ? (
          <p className="flex items-baseline justify-between gap-4 text-brand-900">
            <span>
              {quantity} × {money(each!)}
            </span>
            <span className="text-xl font-bold">{money(total)}</span>
          </p>
        ) : (
          <p className="text-brand-900">We&apos;ll confirm the price with you.</p>
        )}
        <p className="mt-1 text-sm text-muted">Pay when we confirm your order. Online payment is coming soon.</p>
      </div>

      <div className="space-y-5 border-t border-brand-100 pt-6">
        <h2 className="text-xl font-bold text-brand-900">Your details</h2>
        <Field label="Your full name" htmlFor="full_name" required>
          <input id="full_name" name="full_name" required maxLength={200} autoComplete="name" className={inputClass} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Phone / WhatsApp" htmlFor="phone" hint="Phone or email is required">
            <input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={40} className={inputClass} />
          </Field>
          <Field label="Email" htmlFor="email">
            <input id="email" name="email" type="email" autoComplete="email" className={inputClass} />
          </Field>
        </div>
        <Field label="Anything else? (delivery or collection, other details)" htmlFor="notes">
          <textarea id="notes" name="notes" rows={3} maxLength={2000} className={inputClass} />
        </Field>
        <ConsentCheckbox />
        <FormStatus error={error} />
        <SubmitButton pending={pending}>Send order request</SubmitButton>
        {whatsapp && (
          <p className="text-center text-sm text-muted">
            or{" "}
            <a
              href={whatsappLink(whatsapp, `Hello Chase Care, I'd like to order:\n${summaryLines.join("\n")}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-700 underline"
            >
              order on WhatsApp
            </a>
          </p>
        )}
      </div>
    </form>
  );
}
