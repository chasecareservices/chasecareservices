import Link from "next/link";
import { createAgreementTemplate } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, PageHeader, adminInput, formatDateTime } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";

export const metadata = { title: "Agreement wording" };

export default async function AgreementTemplatesPage() {
  const staff = await requirePermission("clients.view");
  const { data: templates } = await staff.supabase.from("agreement_templates").select("id, name, version, is_active, updated_at").order("name");
  return (
    <>
      <PageHeader
        title="Agreement wording"
        intro="The standard wording of your service agreements. Each client's agreement is filled in from one of these."
        actions={
          <Link href="/admin/agreements" className="text-sm font-semibold text-brand-700 hover:underline">
            ← Agreements
          </Link>
        }
      />
      <div className="space-y-6">
        <Card>
          <ul className="divide-y divide-gray-100">
            {(templates ?? []).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <Link href={`/admin/agreements/templates/${t.id}`} className="font-semibold text-brand-800 hover:underline">
                    {t.name}
                  </Link>
                  {!t.is_active && <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-700">Not in use</span>}
                  <p className="text-sm text-muted">
                    version {t.version} · last changed {formatDateTime(t.updated_at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        {staff.can("clients.edit") && (
          <Card title="New agreement wording">
            <ActionForm action={createAgreementTemplate} submitLabel="Create" inline>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="text-sm font-medium text-brand-900">
                  Name
                  <input name="name" required maxLength={120} placeholder="e.g. Respite Stay Agreement" className={adminInput} />
                </label>
                <label className="text-sm font-medium text-brand-900">
                  Start from
                  <select name="copy_from" className={adminInput}>
                    <option value="">A short outline</option>
                    {(templates ?? []).map((t) => (
                      <option key={t.id} value={t.id}>
                        A copy of {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
