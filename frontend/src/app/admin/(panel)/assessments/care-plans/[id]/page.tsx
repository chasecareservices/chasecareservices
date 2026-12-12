import Link from "next/link";
import { notFound } from "next/navigation";
import { saveCarePlanTemplate } from "../../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, Notice, PageHeader, adminInput } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { SERVICES, type ServiceKey } from "@/lib/assessments";

export const metadata = { title: "Edit care plan template" };

export default async function CarePlanTemplatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const staff = await requirePermission("clients.view");
  const { data: t } = await staff.supabase
    .from("care_plan_templates")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!t) notFound();
  const ro = !staff.can("clients.edit");
  const field = (
    name: string,
    label: string,
    value: string,
    rows: number,
    hint?: string,
    max = 2000,
  ) => (
    <label className="block text-sm font-medium text-brand-900">
      {label}
      {hint && (
        <span className="block text-xs font-normal text-muted">{hint}</span>
      )}
      <textarea
        name={name}
        defaultValue={value}
        rows={rows}
        maxLength={max}
        readOnly={ro}
        className={adminInput}
      />
    </label>
  );
  return (
    <>
      <PageHeader
        title={t.name}
        intro="Answers from the approved assessment are added to these when the client's care plan is started."
        actions={
          <Link
            href="/admin/assessments/care-plans"
            className="text-sm font-semibold text-brand-700 hover:underline"
          >
            ← Care plan templates
          </Link>
        }
      />
      {saved === "new" && <Notice>Created. Fill it in, then save.</Notice>}
      {saved === "1" && (
        <Notice>Saved. Care plans already started are not changed.</Notice>
      )}
      <ActionForm action={saveCarePlanTemplate} submitLabel="Save template">
        <input type="hidden" name="id" value={t.id} />
        <Card>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm font-medium text-brand-900">
              Name
              <input
                name="name"
                defaultValue={t.name}
                required
                maxLength={120}
                readOnly={ro}
                className={adminInput}
              />
            </label>
            <label className="text-sm font-medium text-brand-900">
              Service
              <select
                name="service"
                defaultValue={t.service}
                disabled={ro}
                className={adminInput}
              >
                {(Object.keys(SERVICES) as ServiceKey[]).map((k) => (
                  <option key={k} value={k}>
                    {SERVICES[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-brand-900">
              Review and reassess every
              <select
                name="review_months"
                defaultValue={String(t.review_months)}
                disabled={ro}
                className={adminInput}
              >
                {[1, 2, 3, 4, 6, 9, 12, 18, 24].map((m) => (
                  <option key={m} value={m}>
                    {m} month{m === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-4 space-y-4">
            {field(
              "about_me",
              "About me (starting text)",
              t.about_me ?? "",
              3,
              "Usually left empty: filled from the assessment.",
            )}
            {field(
              "goals",
              "Goals (one per line)",
              t.goals.join("\n"),
              5,
              "Up to 15.",
            )}
            {field(
              "visit_tasks",
              "Each visit: tasks (one per line)",
              t.visit_tasks.join("\n"),
              9,
              "Up to 30. Carers see these as a checklist.",
            )}
            {field("risks", "Risks and how to manage them", t.risks ?? "", 3)}
            {field(
              "medication_notes",
              "Medication",
              t.medication_notes ?? "",
              3,
            )}
            <label className="flex items-center gap-2 text-sm font-medium text-brand-900">
              <input
                type="checkbox"
                name="is_active"
                defaultChecked={t.is_active}
                disabled={ro}
                className="h-4 w-4"
              />
              In use
            </label>
          </div>
        </Card>
      </ActionForm>
    </>
  );
}
