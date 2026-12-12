import Link from "next/link";
import { notFound } from "next/navigation";
import { saveTemplate } from "../../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { TemplateEditor } from "@/components/admin/TemplateEditor";
import { AssessmentForm } from "@/components/assessments/AssessmentForm";
import {
  Card,
  Notice,
  PageHeader,
  adminInput,
  formatDateTime,
} from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { SERVICES, toSections, type ServiceKey } from "@/lib/assessments";

export const metadata = { title: "Edit assessment template" };

export default async function TemplatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; preview?: string }>;
}) {
  const [{ id }, { saved, preview }] = await Promise.all([
    params,
    searchParams,
  ]);
  const staff = await requirePermission("clients.view");
  const { data: t } = await staff.supabase
    .from("assessment_templates")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!t) notFound();
  const sections = toSections(t.sections);
  const canEdit = staff.can("clients.edit") && !preview;

  return (
    <>
      <PageHeader
        title={t.name}
        intro={`${SERVICES[t.service as ServiceKey] ?? t.service} · version ${t.version} · last changed ${formatDateTime(t.updated_at)}`}
        actions={
          <>
            <Link
              href={
                preview
                  ? `/admin/assessments/templates/${id}`
                  : `/admin/assessments/templates/${id}?preview=1`
              }
              className="text-sm font-semibold text-brand-700 hover:underline"
            >
              {preview ? "Back to editing" : "Preview as the nurse sees it"}
            </Link>
            <Link
              href="/admin/assessments/templates"
              className="text-sm font-semibold text-brand-700 hover:underline"
            >
              ← All templates
            </Link>
          </>
        }
      />
      {saved === "new" && (
        <Notice>
          Template created. Add your sections and questions, then save.
        </Notice>
      )}
      {saved === "1" && <Notice>Template saved.</Notice>}

      {preview || !staff.can("clients.edit") ? (
        <Card>
          <AssessmentForm
            sections={sections}
            initialAnswers={{}}
            mode="preview"
          />
        </Card>
      ) : (
        canEdit && (
          <ActionForm action={saveTemplate} submitLabel="Save template">
            <input type="hidden" name="id" value={t.id} />
            <Card className="mb-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="text-sm font-medium text-brand-900">
                  Name
                  <input
                    name="name"
                    defaultValue={t.name}
                    required
                    maxLength={120}
                    className={adminInput}
                  />
                </label>
                <label className="text-sm font-medium text-brand-900">
                  Service
                  <select
                    name="service"
                    defaultValue={t.service}
                    className={adminInput}
                  >
                    {(Object.keys(SERVICES) as ServiceKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SERVICES[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium text-brand-900 md:col-span-2">
                  Description (for the office)
                  <input
                    name="description"
                    defaultValue={t.description ?? ""}
                    maxLength={500}
                    className={adminInput}
                  />
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-brand-900">
                  <input
                    type="checkbox"
                    name="is_active"
                    defaultChecked={t.is_active}
                    className="h-4 w-4"
                  />
                  In use (can be chosen when booking an assessment)
                </label>
              </div>
            </Card>
            <TemplateEditor initial={sections} />
          </ActionForm>
        )
      )}
    </>
  );
}
