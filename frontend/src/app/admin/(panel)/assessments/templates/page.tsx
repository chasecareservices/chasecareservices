import Link from "next/link";
import { createTemplate } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, PageHeader, adminInput } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { SERVICES, toSections, type ServiceKey } from "@/lib/assessments";

export const metadata = { title: "Assessment templates" };

export default async function TemplatesPage() {
  const staff = await requirePermission("clients.view");
  const { data: templates } = await staff.supabase
    .from("assessment_templates")
    .select(
      "id, name, service, description, version, is_active, sections, updated_at",
    )
    .eq("kind", "assessment")
    .order("name");
  const canEdit = staff.can("clients.edit");
  const byService = (Object.keys(SERVICES) as ServiceKey[])
    .map((key) => ({
      key,
      label: SERVICES[key],
      items: (templates ?? []).filter((t) => t.service === key),
    }))
    .filter((g) => g.items.length || g.key !== "general");

  return (
    <>
      <PageHeader
        title="Assessment templates"
        intro="The forms nurses fill in at the home visit. Each service has its own; edit the questions any time."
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
        {byService.map((g) => (
          <Card key={g.key} title={g.label}>
            {g.items.length ? (
              <ul className="divide-y divide-gray-100">
                {g.items.map((t) => {
                  const sections = toSections(t.sections);
                  const count = sections.reduce(
                    (n, s) => n + s.questions.length,
                    0,
                  );
                  return (
                    <li
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <Link
                          href={`/admin/assessments/templates/${t.id}`}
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
                          {sections.length} sections · {count} questions ·
                          version {t.version}
                          {t.description ? ` · ${t.description}` : ""}
                        </p>
                      </div>
                      <Link
                        href={`/admin/assessments/templates/${t.id}`}
                        className="text-sm font-semibold text-brand-700 hover:underline"
                      >
                        {canEdit ? "Edit" : "View"}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted">No template yet.</p>
            )}
          </Card>
        ))}

        {canEdit && (
          <Card title="New template">
            <ActionForm
              action={createTemplate}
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
                    placeholder="e.g. Dementia Care Assessment"
                    className={adminInput}
                  />
                </label>
                <label className="text-sm font-medium text-brand-900">
                  Service
                  <select name="service" required className={adminInput}>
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
                    <option value="">A blank form</option>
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
