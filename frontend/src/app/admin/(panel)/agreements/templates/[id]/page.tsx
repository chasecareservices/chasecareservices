import Link from "next/link";
import { notFound } from "next/navigation";
import { saveAgreementTemplate } from "../../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { AgreementText } from "@/components/agreements/AgreementText";
import { Card, Notice, PageHeader, adminInput, formatDateTime } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { AGREEMENT_PLACEHOLDERS } from "@/lib/agreements";

export const metadata = { title: "Edit agreement wording" };

export default async function AgreementTemplatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const staff = await requirePermission("clients.view");
  const { data: t } = await staff.supabase.from("agreement_templates").select("*").eq("id", id).maybeSingle();
  if (!t) notFound();
  const canEdit = staff.can("clients.edit");
  return (
    <>
      <PageHeader
        title={t.name}
        intro={`Version ${t.version} · last changed ${formatDateTime(t.updated_at)}. Agreements already sent keep the wording they were sent with.`}
        actions={
          <Link href="/admin/agreements/templates" className="text-sm font-semibold text-brand-700 hover:underline">
            ← Agreement wording
          </Link>
        }
      />
      {saved === "new" && <Notice>Created. Write the agreement, then save.</Notice>}
      {saved === "1" && <Notice>Saved.</Notice>}
      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        {canEdit ? (
          <ActionForm action={saveAgreementTemplate} submitLabel="Save wording">
            <input type="hidden" name="id" value={t.id} />
            <Card>
              <label className="block text-sm font-medium text-brand-900">
                Name
                <input name="name" defaultValue={t.name} required maxLength={120} className={adminInput} />
              </label>
              <label className="mt-4 block text-sm font-medium text-brand-900">
                Wording
                <textarea name="body" defaultValue={t.body} required rows={28} maxLength={30000} className={`${adminInput} font-mono text-sm leading-relaxed`} />
              </label>
              <label className="mt-4 flex items-center gap-2 text-sm font-medium text-brand-900">
                <input type="checkbox" name="is_active" defaultChecked={t.is_active} className="h-4 w-4" />
                In use (can be chosen for a new agreement)
              </label>
            </Card>
          </ActionForm>
        ) : (
          <Card>
            <AgreementText body={t.body} />
          </Card>
        )}
        <div className="space-y-6">
          <Card title="Words filled in for each client">
            <p className="mb-3 text-sm text-muted">Type these exactly, with the double curly brackets. They are replaced when you create a client&apos;s agreement.</p>
            <dl className="space-y-2 text-sm">
              {Object.entries(AGREEMENT_PLACEHOLDERS).map(([k, v]) => (
                <div key={k}>
                  <dt className="font-mono font-semibold text-brand-800">{`{{${k}}}`}</dt>
                  <dd className="text-muted">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card title="Layout tips">
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li>Leave an empty line between paragraphs.</li>
              <li>A first line in CAPITALS becomes the title.</li>
              <li>A line starting with a number and a full stop (e.g. “3. Fees”) becomes a heading.</li>
              <li>Have the wording checked by your adviser before using it with families.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
