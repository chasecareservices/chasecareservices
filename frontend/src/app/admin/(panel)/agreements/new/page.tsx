import Link from "next/link";
import { redirect } from "next/navigation";
import { createAgreement } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, PageHeader, adminInput } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";

export const metadata = { title: "New service agreement" };

const UUID = /^[0-9a-f-]{36}$/;

export default async function NewAgreementPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const staff = await requirePermission("clients.edit");
  if (!client || !UUID.test(client)) redirect("/admin/clients");
  const [{ data: c }, { data: templates }, { data: links }, { data: plan }] = await Promise.all([
    staff.supabase.from("care_clients").select("id, full_name").eq("id", client).maybeSingle(),
    staff.supabase.from("agreement_templates").select("id, name").eq("is_active", true).order("name"),
    staff.supabase.rpc("list_family_contacts", { client }),
    staff.supabase.from("care_plans").select("visit_tasks").eq("client_id", client).maybeSingle(),
  ]);
  if (!c) redirect("/admin/clients");
  const family = (links ?? []).filter((l) => l.is_active).map((l) => ({ id: l.user_id, name: l.full_name || l.email || "Family member", relationship: l.relationship }));
  const services = plan?.visit_tasks?.length ? `Home care for ${c.full_name}, including:\n${plan.visit_tasks.map((t) => `- ${t}`).join("\n")}\n\nDays and hours: ` : "";

  return (
    <>
      <PageHeader
        title="New service agreement"
        intro={
          <>
            For{" "}
            <Link href={`/admin/care-clients/${c.id}`} className="font-semibold text-brand-700 underline">
              {c.full_name}
            </Link>
            . You can check and change the full wording before sending it.
          </>
        }
      />
      {!family.length ? (
        <Card>
          <p className="text-sm">
            The family member who signs needs a family portal login first.{" "}
            <Link href={`/admin/care-clients/${c.id}#family`} className="font-semibold text-brand-700 underline">
              Give a family member access
            </Link>
            .
          </p>
        </Card>
      ) : (
        <ActionForm action={createAgreement} submitLabel="Create draft">
          <input type="hidden" name="client_id" value={c.id} />
          <Card>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="text-sm font-medium text-brand-900">
                Agreement
                <select name="template_id" required className={adminInput}>
                  {(templates ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium text-brand-900">
                Who signs (and pays)
                <select name="family_user_id" required className={adminInput}>
                  {family.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                      {f.relationship ? ` (${f.relationship})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium text-brand-900">
                Care starts on
                <input type="date" name="start_date" required className={adminInput} />
              </label>
              <label className="text-sm font-medium text-brand-900 md:col-span-3">
                The care to be provided
                <textarea name="services" required rows={7} maxLength={5000} defaultValue={services} className={adminInput} placeholder="e.g. Home care visits Monday to Friday, 8am to 2pm: personal care, meals, medication prompts and companionship." />
              </label>
              <label className="text-sm font-medium text-brand-900 md:col-span-3">
                Fees and how to pay
                <textarea
                  name="fees"
                  required
                  rows={4}
                  maxLength={5000}
                  className={adminInput}
                  placeholder="e.g. GHS 2,500 a month, paid in advance by the 1st of each month by mobile money or bank transfer."
                />
              </label>
            </div>
          </Card>
        </ActionForm>
      )}
    </>
  );
}
