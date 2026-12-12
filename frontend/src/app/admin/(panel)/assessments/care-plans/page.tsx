import Link from "next/link";
import { createCarePlanTemplate } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, PageHeader, adminInput } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { SERVICES, type ServiceKey } from "@/lib/assessments";

export const metadata = { title: "Care plan templates" };

export default async function CarePlanTemplatesPage() {
  const staff = await requirePermission("clients.view");
  const { data: templates } = await staff.supabase
    .from("care_plan_templates")
    .select("id, name, service, goals, visit_tasks, review_months, is_active")
    .order("name");
  const canEdit = staff.can("clients.edit");
  return (
    <>
      <PageHeader
        title="Care plan templates"
        intro="The starting care plan for each service. When an assessment is approved, the nurse's answers are added to it to make the client's care plan."
        actions={
          <Link
            href="/admin/assessments"
            className="text-sm font-semibold text-brand-700 hover:underline"
          >
            ← Assessments
          </Link>
        }
      />
      <div className="space-y-6">
        <Card>
          <ul className="divide-y divide-gray-100">
            {(templates ?? []).map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <Link
                    href={`/admin/assessments/care-plans/${t.id}`}
                    className="font-semibold text-brand-800 hover:underline"
                  >
                    {t.name}
                  </Link>
                  {!t.is_active && (
                    <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-700">
                      Not in use
                    </span>
                  )}
                  <p className="text-sm text-muted">
                    {SERVICES[t.service as ServiceKey] ?? t.service} ·{" "}
                    {t.goals.length} goals · {t.visit_tasks.length} tasks each
                    visit · review every {t.review_months} months
                  </p>
                </div>
                <Link
                  href={`/admin/assessments/care-plans/${t.id}`}
                  className="text-sm font-semibold text-brand-700 hover:underline"
                >
                  {canEdit ? "Edit" : "View"}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        {canEdit && (
          <Card title="New care plan template">
            <ActionForm
              action={createCarePlanTemplate}
              submitLabel="Create template"
              inline
            >
              <div className="grid gap-4 md:grid-cols-3">
                <label className="text-sm font-medium text-brand-900">
                  Name
                  <input
                    name="name"
                    required
                    maxLength={120}
                    placeholder="e.g. Dementia Care Plan"
                    className={adminInput}
                  />
                </label>
                <label className="text-sm font-medium text-brand-900">
                  Service
                  <select name="service" className={adminInput}>
                    {(Object.keys(SERVICES) as ServiceKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SERVICES[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium text-brand-900">
                  Start from
                  <select name="copy_from" className={adminInput}>
                    <option value="">Blank</option>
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
