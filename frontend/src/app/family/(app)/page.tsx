import { AnnouncementList } from "@/components/announcements/AnnouncementList";
import { InstallApp } from "@/components/portal/InstallApp";
import { PushToggle } from "@/components/portal/PushToggle";
import Link from "next/link";
import { familySaveLocation, messageOffice } from "@/app/family/actions";
import { DocumentView } from "@/components/documents/DocumentView";
import { LocationPicker } from "@/components/forms/LocationPicker";
import { ActionForm } from "@/components/admin/ActionForm";
import { FamilyVisitStatus } from "@/components/family/FamilyBits";
import { Mood, formatVisitDate, hhmm } from "@/components/portal/ReportBits";
import { mapsLink, todayInGhana } from "@/lib/care";
import { requireFamily } from "@/lib/family/session";
import { balance, formatTotals, totalsByCurrency } from "@/lib/billing";

export const metadata = { title: "Home" };

type Person = {
  relationship: string | null;
  id: string;
  full_name: string;
  preferred_name: string | null;
  area: string | null;
  address: string | null;
  digital_address: string | null;
  home_lat: number | null;
  home_lng: number | null;
};

export default async function FamilyHome({ searchParams }: { searchParams: Promise<{ client?: string; sent?: string; location?: string }> }) {
  const [{ client: chosen, sent, location }, family] = await Promise.all([searchParams, requireFamily()]);
  const { data: news } = await family.supabase.from("portal_announcements").select("id, title, body, important, publish_at").order("publish_at", { ascending: false }).limit(5);
  const { data: links } = await family.supabase
    .from("care_family_links")
    .select("client_id, relationship, client:care_clients(id, full_name, preferred_name, area, address, digital_address, home_lat, home_lng)")
    .eq("user_id", family.user.id);
  const people = (links ?? [])
    .map((l) => ({ relationship: l.relationship, ...(l.client as unknown as Omit<Person, "relationship"> | null) }))
    .filter((p): p is Person => Boolean(p.id));

  if (!people.length) {
    return (
      <div className="rounded-2xl bg-white p-6 ring-1 ring-brand-100">
        <h1 className="text-2xl font-bold text-brand-900">Welcome, {family.firstName}</h1>
        <p className="mt-2 text-muted">Your account isn&apos;t linked to anyone&apos;s care yet. Please call the Chase Care office and they will set it up.</p>
      </div>
    );
  }

  const person = people.find((p) => p.id === chosen) ?? people[0];
  const name = person.preferred_name || person.full_name;
  const today = todayInGhana();
  const inTwoWeeks = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  const [{ data: planDocs }, { data: pendingLocation }] = await Promise.all([
    family.supabase.from("care_documents").select("id, name, mime_type, drive_file_id").eq("client_id", person.id).eq("category", "care_plan").order("created_at", { ascending: false }),
    family.supabase.from("care_location_requests").select("created_at").eq("client_id", person.id).eq("status", "pending").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const hasLocation = person.home_lat != null || Boolean(person.address) || Boolean(person.digital_address);
  const [{ data: visits }, { data: reports }, { data: plan }] = await Promise.all([
    family.supabase.rpc("family_visits", { client: person.id, from_date: today, to_date: inTwoWeeks }),
    family.supabase.rpc("family_visit_reports", { client: person.id, max_rows: 10 }),
    family.supabase.from("care_plans").select("about_me, goals, visit_tasks, review_date").eq("client_id", person.id).maybeSingle(),
  ]);
  const { data: agreements } = await family.supabase.from("service_agreements").select("id, title, status, signed_at").eq("client_id", person.id).order("created_at", { ascending: false });
  const { data: openBills } = await family.supabase.from("care_bills").select("amount, paid_amount, currency, due_date, status").eq("status", "open");
  const overdueBills = (openBills ?? []).filter((b) => b.due_date < today);
  const toSign = (agreements ?? []).filter((a) => a.status === "sent");
  const signed = (agreements ?? []).filter((a) => a.status === "signed");

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-3xl font-bold text-brand-900">Hello, {family.firstName}</h1>
        <InstallApp app="family" />
        <div className="mt-4">
          <PushToggle app="family" />
        </div>
        <p className="mt-1 text-muted">
          How {name}&apos;s care is going{person.relationship ? ` · you are ${name}'s ${person.relationship.toLowerCase()}` : ""}.
        </p>
        {toSign.map((a) => (
          <div key={a.id} role="note" className="mt-4 rounded-2xl bg-accent-50 p-4 text-ink ring-2 ring-accent-400">
            <p className="font-semibold">Please read and sign: {a.title}</p>
            <Link href={`/family/agreements/${a.id}`} className="mt-2 inline-flex min-h-11 items-center rounded-full bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-700">
              Read and sign
            </Link>
          </div>
        ))}
        {signed.length > 0 && (
          <p className="mt-3 text-sm">
            {signed.map((a) => (
              <Link key={a.id} href={`/family/agreements/${a.id}`} className="mr-3 font-semibold text-brand-700 underline">
                Your signed agreement: {a.title}
              </Link>
            ))}
          </p>
        )}
        {!!openBills?.length && (
          <div role="note" className={`mt-4 rounded-2xl p-4 ring-1 ${overdueBills.length ? "bg-red-50 ring-red-200" : "bg-white ring-brand-100"}`}>
            <p className="font-semibold text-brand-900">
              {overdueBills.length ? "A payment is overdue" : "Payment due"}: {formatTotals(totalsByCurrency(openBills, balance))}
            </p>
            <Link href="/family/payments" className="mt-1 inline-block text-sm font-semibold text-brand-700 underline">
              See bills and receipts
            </Link>
          </div>
        )}
        {people.length > 1 && (
          <nav aria-label="Family members" className="mt-4 flex flex-wrap gap-2">
            {people.map((p) => (
              <Link
                key={p.id}
                href={`/family?client=${p.id}`}
                aria-current={p.id === person.id ? "page" : undefined}
                className="min-h-11 rounded-full px-4 py-2.5 text-sm font-semibold ring-1 ring-brand-200 aria-[current=page]:bg-brand-800 aria-[current=page]:text-white"
              >
                {p.preferred_name || p.full_name}
              </Link>
            ))}
          </nav>
        )}
      </section>

      <AnnouncementList items={news ?? []} />

      <section id="visits" aria-labelledby="visits-h" className="scroll-mt-24">
        <h2 id="visits-h" className="text-xl font-bold text-brand-900">
          Visits in the next two weeks
        </h2>
        {!visits?.length ? (
          <p className="mt-3 rounded-2xl bg-white p-5 text-muted ring-1 ring-brand-100">No visits are booked yet. The office will add them here.</p>
        ) : (
          <ul className="mt-3 divide-y divide-brand-100 overflow-hidden rounded-2xl bg-white ring-1 ring-brand-100">
            {visits.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span>
                  <span className="block font-semibold text-brand-900">
                    {v.shift_date === today ? "Today" : formatVisitDate(v.shift_date)}, {hhmm(v.start_time)}–{hhmm(v.end_time)}
                  </span>
                  <span className="block text-sm text-muted">With {v.worker_first_name}</span>
                </span>
                <FamilyVisitStatus status={v.visit_status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="reports" aria-labelledby="reports-h" className="scroll-mt-24">
        <h2 id="reports-h" className="text-xl font-bold text-brand-900">
          Latest daily logs
        </h2>
        <p className="mt-1 text-sm text-muted">Daily logs appear here once the office has read them.</p>
        {!reports?.length ? (
          <p className="mt-3 rounded-2xl bg-white p-5 text-muted ring-1 ring-brand-100">No daily logs to show yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {reports.map((r) => (
              <li key={r.id}>
                <Link href={`/family/report/${r.id}?client=${person.id}`} className="block rounded-2xl bg-white p-4 ring-1 ring-brand-100 hover:ring-brand-300">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-brand-900">
                      {formatVisitDate(r.visit_date)} · with {r.worker_first_name}
                    </span>
                    <Mood mood={r.mood} />
                  </span>
                  <span className="mt-1 line-clamp-2 block text-ink">{r.summary}</span>
                  <span className="mt-1 block text-sm font-semibold text-brand-700 underline">Read the full report</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div id="plan" className="-mb-8 scroll-mt-24" aria-hidden="true" />
      {plan && (plan.about_me || plan.goals.length || plan.visit_tasks.length) ? (
        <section aria-labelledby="plan-h" className="rounded-2xl bg-white p-5 ring-1 ring-brand-100">
          <h2 id="plan-h" className="text-xl font-bold text-brand-900">
            {name}&apos;s care plan
          </h2>
          {plan.about_me && <p className="mt-2 whitespace-pre-line">{plan.about_me}</p>}
          {plan.goals.length > 0 && (
            <>
              <h3 className="mt-4 font-semibold text-brand-900">What we are working towards</h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {plan.goals.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </>
          )}
          {plan.visit_tasks.length > 0 && (
            <>
              <h3 className="mt-4 font-semibold text-brand-900">What happens on each visit</h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {plan.visit_tasks.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </>
          )}
          {plan.review_date && <p className="mt-4 text-sm text-muted">Next review: {formatVisitDate(plan.review_date)}. Tell us anything you&apos;d like changed.</p>}
        </section>
      ) : null}

      {planDocs && planDocs.length > 0 && (
        <section aria-labelledby="plan-docs-h" className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-brand-100">
          <h2 id="plan-docs-h" className="text-xl font-bold text-brand-900">
            Care plan documents
          </h2>
          {planDocs.map((d) => (
            <div key={d.id}>
              <h3 className="mb-2 font-semibold text-brand-900">{d.name}</h3>
              <DocumentView doc={d} />
            </div>
          ))}
          <p className="text-sm text-muted">For reading here only. Ask the office if you need a copy.</p>
        </section>
      )}

      <section id="location" aria-labelledby="location-h" className="scroll-mt-24 rounded-2xl bg-white p-5 ring-1 ring-brand-100">
        <h2 id="location-h" className="text-xl font-bold text-brand-900">
          {name}&apos;s home location
        </h2>
        {location === "saved" && (
          <p role="status" className="mt-2 rounded-xl bg-green-50 p-3 text-green-900 ring-1 ring-green-200">
            ✓ Saved. Caregivers can now find the home and confirm their visits there.
          </p>
        )}
        {location === "sent" && (
          <p role="status" className="mt-2 rounded-xl bg-green-50 p-3 text-green-900 ring-1 ring-green-200">
            ✓ Sent to the office. They&apos;ll check it and update the record.
          </p>
        )}
        {hasLocation ? (
          <div className="mt-2 text-base">
            {person.address && <p>{person.address}</p>}
            {person.digital_address && <p>Digital address: {person.digital_address}</p>}
            {person.home_lat != null && person.home_lng != null && (
              <a href={mapsLink(person.home_lat, person.home_lng)} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">
                See the pin in Google Maps
              </a>
            )}
          </div>
        ) : (
          <p className="mt-2 text-muted">
            We don&apos;t have the home location yet. Adding it helps caregivers find the home and confirm their visits.
          </p>
        )}
        {pendingLocation && !location && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">You sent a change on {formatVisitDate(pendingLocation.created_at.slice(0, 10))}. The office will check it soon.</p>
        )}
        <details className="mt-4 rounded-xl bg-brand-50 p-4" open={!hasLocation}>
          <summary className="min-h-10 cursor-pointer font-semibold text-brand-800">{hasLocation ? "Something wrong? Send a correction" : "Add the home location"}</summary>
          <p className="mt-2 text-sm text-muted">
            {hasLocation ? "The office checks changes before they reach the caregivers." : "Fill in what you know. If you are at the home now, “Use my location” drops the pin exactly."}
          </p>
          <ActionForm action={familySaveLocation} submitLabel={hasLocation ? "Send to the office" : "Save location"} pendingLabel="Saving…" className="mt-3">
            <input type="hidden" name="client_id" value={person.id} />
            <div className="space-y-4">
              <label className="block text-sm font-semibold text-brand-900">
                House address or directions
                <input name="address" maxLength={300} placeholder="e.g. Blue gate opposite the Shell station, Spintex Road" className="mt-1 block w-full rounded-xl border-2 border-brand-200 bg-white px-3 py-2 text-base" />
              </label>
              <label className="block text-sm font-semibold text-brand-900">
                Ghana Post digital address
                <input name="digital_address" maxLength={14} placeholder="GA-000-0000" autoCapitalize="characters" className="mt-1 block w-full rounded-xl border-2 border-brand-200 bg-white px-3 py-2 text-base" />
              </label>
              <div>
                <p className="text-sm font-semibold text-brand-900">Pin on the map</p>
                <LocationPicker initial={person.home_lat != null && person.home_lng != null ? { lat: person.home_lat, lng: person.home_lng } : null} />
              </div>
            </div>
          </ActionForm>
        </details>
      </section>

      <section id="message" aria-labelledby="message-h" className="scroll-mt-24 rounded-2xl bg-white p-5 ring-1 ring-brand-100">
        <h2 id="message-h" className="text-xl font-bold text-brand-900">
          Message the office
        </h2>
        {sent && (
          <p role="status" className="mt-2 rounded-xl bg-green-50 p-3 text-green-900 ring-1 ring-green-200">
            ✓ Message sent. The office will get back to you, usually within one working day.
          </p>
        )}
        <p className="mt-1 text-sm text-muted">A question, a change of plans, or anything we should know. For anything urgent, please call.</p>
        <ActionForm action={messageOffice} submitLabel="Send message" pendingLabel="Sending…" className="mt-3">
          <input type="hidden" name="client_id" value={person.id} />
          <label htmlFor="message-text" className="sr-only">
            Your message
          </label>
          <textarea
            id="message-text"
            name="message"
            required
            maxLength={2000}
            rows={4}
            placeholder={`e.g. ${name} has a doctor's appointment on Friday at 10 am.`}
            className="block w-full rounded-xl border-2 border-brand-200 bg-white px-3 py-2 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
          />
        </ActionForm>
      </section>
    </div>
  );
}
