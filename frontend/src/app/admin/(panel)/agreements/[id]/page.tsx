import Link from "next/link";
import { notFound } from "next/navigation";
import { saveAgreementDraft, sendAgreement, voidAgreement } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { AgreementStatusBadge } from "@/components/agreements/AgreementStatusBadge";
import { AgreementText } from "@/components/agreements/AgreementText";
import { PrintButton } from "@/components/agreements/PrintButton";
import { Card, Notice, PageHeader, adminInput, formatDateTime } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { longDate, unfilled } from "@/lib/agreements";

export const metadata = { title: "Service agreement" };

const SAVED: Record<string, string> = {
  draft: "Draft created. Read it through, change anything you need, then send it to the family.",
  "1": "Saved.",
  sent: "Sent. The family member has been emailed and notified, and can sign in their portal.",
  void: "The agreement is now void.",
};

export default async function AgreementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; edit?: string }> }) {
  const [{ id }, { saved, edit }] = await Promise.all([params, searchParams]);
  const staff = await requirePermission("clients.view");
  const { data: a } = await staff.supabase
    .from("service_agreements")
    .select(
      "*, client:care_clients(id, full_name), sender:profiles!service_agreements_sent_by_fkey(full_name)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();
  const client = a.client as unknown as { id: string; full_name: string };
  const { data: contacts } = await staff.supabase.rpc("list_family_contacts", { client: a.client_id });
  const familyName = (contacts ?? []).find((c) => c.user_id === a.family_user_id)?.full_name;
  const sender = (a.sender as unknown as { full_name: string | null } | null)?.full_name;
  const canEdit = staff.can("clients.edit");
  const editing = canEdit && a.status === "draft" && edit === "1";
  const missing = unfilled(a.body);

  return (
    <>
      <p className="mb-4 print:hidden">
        <Link href={`/admin/care-clients/${client.id}`} className="text-sm font-medium text-brand-700 underline">
          ← {client.full_name}
        </Link>
      </p>
      {saved && SAVED[saved] && <Notice>{SAVED[saved]}</Notice>}
      <div className="print:hidden">
        <PageHeader title={`${a.title}: ${client.full_name}`} intro={familyName ? `To be signed by ${familyName}` : undefined} actions={<AgreementStatusBadge status={a.status} />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[3fr_1fr]">
        <div>
          {editing ? (
            <ActionForm action={saveAgreementDraft} submitLabel="Save draft">
              <input type="hidden" name="id" value={a.id} />
              <Card>
                <label className="block text-sm font-medium text-brand-900">
                  Title
                  <input name="title" defaultValue={a.title} required maxLength={160} className={adminInput} />
                </label>
                <label className="mt-4 block text-sm font-medium text-brand-900">
                  Wording
                  <textarea name="body" defaultValue={a.body} required rows={30} maxLength={40000} className={`${adminInput} font-mono text-sm leading-relaxed`} />
                </label>
              </Card>
            </ActionForm>
          ) : (
            <article className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 sm:p-10 print:p-0 print:shadow-none print:ring-0">
              {a.status === "void" && <p className="mb-4 rounded-lg bg-gray-100 p-3 text-sm font-semibold text-gray-700">VOID: {a.void_reason}</p>}
              <AgreementText body={a.body} />
              {a.status === "signed" && a.signature && (
                <figure className="mt-10 border-t border-gray-200 pt-6">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.signature} alt={`Signature of ${a.signer_name}`} className="h-24 w-64 object-contain" />
                  <figcaption className="mt-1 text-sm text-muted">
                    Signed by {a.signer_name} on {a.signed_at ? longDate(a.signed_at) : ""} in the family portal
                  </figcaption>
                </figure>
              )}
            </article>
          )}
        </div>

        <div className="space-y-6 print:hidden">
          <Card title="Status">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-muted">Created</dt>
                <dd>{formatDateTime(a.created_at)}</dd>
              </div>
              {a.sent_at && (
                <div>
                  <dt className="text-muted">Sent</dt>
                  <dd>
                    {formatDateTime(a.sent_at)}
                    {sender ? ` by ${sender}` : ""}
                  </dd>
                </div>
              )}
              {a.signed_at && (
                <div>
                  <dt className="text-muted">Signed</dt>
                  <dd>
                    {formatDateTime(a.signed_at)} by {a.signer_name}
                  </dd>
                </div>
              )}
              {a.voided_at && (
                <div>
                  <dt className="text-muted">Made void</dt>
                  <dd>{formatDateTime(a.voided_at)}</dd>
                </div>
              )}
            </dl>
            <div className="mt-4">
              <PrintButton />
            </div>
          </Card>

          {canEdit && a.status === "draft" && (
            <Card title="Send to the family">
              {!editing && (
                <p className="mb-3 text-sm">
                  <Link href={`/admin/agreements/${a.id}?edit=1`} className="font-semibold text-brand-700 underline">
                    Change the wording
                  </Link>
                </p>
              )}
              {missing.length > 0 ? (
                <p className="text-sm text-amber-900">Fill in or remove before sending: {missing.map((m) => `{{${m}}}`).join(", ")}</p>
              ) : (
                <ActionForm action={sendAgreement} submitLabel="Send to sign" inline confirm="Send this agreement? The wording can't be changed after it is sent.">
                  <input type="hidden" name="id" value={a.id} />
                  <p className="text-sm text-muted">{familyName} gets an email and a notification, and signs in the family portal.</p>
                </ActionForm>
              )}
            </Card>
          )}

          {canEdit && a.status !== "void" && (
            <Card title="Make void">
              <ActionForm action={voidAgreement} submitLabel="Make void" secondary confirm="Make this agreement void? This can't be undone.">
                <input type="hidden" name="id" value={a.id} />
                <label className="block text-sm font-medium text-brand-900">
                  Reason
                  <input name="void_reason" required maxLength={500} placeholder="e.g. Replaced by a new agreement with updated hours" className={adminInput} />
                </label>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
