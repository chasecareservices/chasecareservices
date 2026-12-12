import Link from "next/link";
import { bookAssessment } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, PageHeader, adminInput } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { SERVICES, type ServiceKey } from "@/lib/assessments";

export const metadata = { title: "Book an assessment visit" };

const UUID = /^[0-9a-f-]{36}$/;

export default async function BookAssessmentPage({
  searchParams,
}: {
  searchParams: Promise<{ enquiry?: string; client?: string }>;
}) {
  const { enquiry, client } = await searchParams;
  const staff = await requirePermission("clients.edit");
  const [{ data: templates }, { data: workers }] = await Promise.all([
    staff.supabase
      .from("assessment_templates")
      .select("id, name, service")
      .eq("kind", "assessment")
      .eq("is_active", true)
      .order("name"),
    staff.supabase.rpc("list_assessors"),
  ]);

  let personName = "";
  let address = "";
  let enquiryId = "";
  let clientId = "";
  let from: { label: string; href: string } | null = null;
  if (enquiry && UUID.test(enquiry)) {
    const { data: e } = await staff.supabase
      .from("enquiries")
      .select("id, full_name, payload")
      .eq("id", enquiry)
      .maybeSingle();
    if (e) {
      const p = (
        e.payload && typeof e.payload === "object" && !Array.isArray(e.payload)
          ? e.payload
          : {}
      ) as Record<string, unknown>;
      const s = (k: string) =>
        typeof p[k] === "string" ? (p[k] as string).trim() : "";
      personName =
        s("care_recipient_name") ||
        (s("who_needs_care") === "Myself" ? e.full_name : "");
      address = [
        s("care_address"),
        s("digital_address"),
        s("care_recipient_location"),
      ]
        .filter(Boolean)
        .join(", ");
      enquiryId = e.id;
      from = {
        label: `the request from ${e.full_name}`,
        href: `/admin/enquiries/${e.id}`,
      };
    }
  } else if (client && UUID.test(client)) {
    const { data: c } = await staff.supabase
      .from("care_clients")
      .select("id, full_name, address, digital_address")
      .eq("id", client)
      .maybeSingle();
    if (c) {
      personName = c.full_name;
      address = [c.address, c.digital_address].filter(Boolean).join(", ");
      clientId = c.id;
      from = { label: c.full_name, href: `/admin/care-clients/${c.id}` };
    }
  }

  const nurses = (workers ?? []).filter((w) => w.is_active);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader
        title={clientId ? "Book a reassessment" : "Book an assessment visit"}
        intro={
          from ? (
            <>
              For{" "}
              <Link
                href={from.href}
                className="font-semibold text-brand-700 underline"
              >
                {from.label}
              </Link>
              . The assessor gets a notification on their phone.
            </>
          ) : (
            "The assessor gets a notification on their phone."
          )
        }
      />
      {!templates?.length ? (
        <Card>
          <p className="text-sm">
            There is no assessment form in use yet.{" "}
            <Link
              href="/admin/assessments/templates"
              className="font-semibold text-brand-700 underline"
            >
              Set up a template first
            </Link>
            .
          </p>
        </Card>
      ) : (
        <ActionForm action={bookAssessment} submitLabel="Book the visit">
          <input type="hidden" name="enquiry_id" value={enquiryId} />
          <input type="hidden" name="client_id" value={clientId} />
          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-brand-900">
                Person to be assessed
                <input
                  name="person_name"
                  required
                  maxLength={120}
                  defaultValue={personName}
                  className={adminInput}
                />
              </label>
              <label className="text-sm font-medium text-brand-900">
                Assessment form
                <select name="template_id" required className={adminInput}>
                  {(Object.keys(SERVICES) as ServiceKey[]).map((k) => {
                    const items = templates.filter((t) => t.service === k);
                    return items.length ? (
                      <optgroup key={k} label={SERVICES[k]}>
                        {items.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </optgroup>
                    ) : null;
                  })}
                </select>
              </label>
              <label className="text-sm font-medium text-brand-900">
                Assessor
                <select
                  name="assessor_id"
                  required
                  className={adminInput}
                  defaultValue={nurses.length === 1 ? nurses[0].id : ""}
                >
                  <option value="" disabled>
                    Choose…
                  </option>
                  {nurses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.full_name}
                    </option>
                  ))}
                </select>
                {!nurses.length ? (
                  <span className="mt-1 block text-xs font-normal text-muted">
                    No one is set up to do assessments yet. Open their page in{" "}
                    <Link
                      href="/admin/care-workers"
                      className="font-semibold text-brand-700 underline"
                    >
                      Care workers
                    </Link>{" "}
                    and tick “Does assessment visits”.
                  </span>
                ) : (
                  <span className="mt-1 block text-xs font-normal text-muted">
                    Only people marked as assessors on the Care workers page are
                    listed.
                  </span>
                )}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium text-brand-900">
                  Date
                  <input
                    type="date"
                    name="visit_date"
                    required
                    min={today}
                    className={adminInput}
                  />
                </label>
                <label className="text-sm font-medium text-brand-900">
                  Time (Ghana)
                  <input
                    type="time"
                    name="visit_time"
                    required
                    defaultValue="10:00"
                    className={adminInput}
                  />
                </label>
              </div>
              <label className="text-sm font-medium text-brand-900 md:col-span-2">
                Address for the visit
                <input
                  name="visit_address"
                  maxLength={300}
                  defaultValue={address}
                  className={adminInput}
                />
              </label>
              <label className="text-sm font-medium text-brand-900 md:col-span-2">
                Note for the nurse (optional)
                <textarea
                  name="office_notes"
                  rows={3}
                  maxLength={2000}
                  className={adminInput}
                  placeholder="e.g. Ask for the daughter, Ama, at the gate."
                />
              </label>
            </div>
          </Card>
        </ActionForm>
      )}
    </>
  );
}
