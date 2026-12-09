import Link from "next/link";
import { AgreementStatusBadge } from "@/components/agreements/AgreementStatusBadge";
import { Card, PageHeader, formatDateTime } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";

export const metadata = { title: "Agreements" };

const VIEWS = [
  { key: "sent", label: "Waiting for signature", statuses: ["sent"] },
  { key: "signed", label: "Signed", statuses: ["signed"] },
  { key: "draft", label: "Drafts", statuses: ["draft"] },
  { key: "all", label: "All", statuses: [] as string[] },
] as const;

export default async function AgreementsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const staff = await requirePermission("clients.view");
  const { data: rows } = await staff.supabase
    .from("service_agreements")
    .select("id, title, status, created_at, sent_at, signed_at, signer_name, client:care_clients(id, full_name)")
    .order("created_at", { ascending: false })
    .limit(300);
  const all = rows ?? [];
  const count = (st: readonly string[]) => (st.length ? all.filter((r) => st.includes(r.status)).length : all.length);
  const view = VIEWS.find((v) => v.key === show) ?? VIEWS[0];
  const list = view.statuses.length ? all.filter((r) => (view.statuses as readonly string[]).includes(r.status)) : all;
  return (
    <>
      <PageHeader
        title="Service agreements"
        intro="Agreements the family reads and signs in their portal before care starts. Create one from the client's page."
        actions={
          <Link href="/admin/agreements/templates" className="inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-brand-800 ring-2 ring-brand-800 hover:bg-brand-50">
            Agreement wording
          </Link>
        }
      />
      <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={`/admin/agreements?show=${v.key}`}
            aria-current={v.key === view.key ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ${v.key === view.key ? "bg-brand-800 text-white" : "bg-white text-brand-800 ring-1 ring-gray-300 hover:bg-brand-50"}`}
          >
            {v.label} ({count(v.statuses)})
          </Link>
        ))}
      </nav>
      <Card>
        {!list.length ? (
          <p className="text-sm text-muted">Nothing here.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {list.map((r) => {
              const client = r.client as unknown as { id: string; full_name: string } | null;
              return (
                <li key={r.id}>
                  <Link href={`/admin/agreements/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-gray-50">
                    <span>
                      <span className="block font-semibold text-brand-900">{client?.full_name}</span>
                      <span className="block text-sm text-muted">
                        {r.title}
                        {r.signed_at ? ` · signed ${formatDateTime(r.signed_at)} by ${r.signer_name}` : r.sent_at ? ` · sent ${formatDateTime(r.sent_at)}` : ` · created ${formatDateTime(r.created_at)}`}
                      </span>
                    </span>
                    <AgreementStatusBadge status={r.status} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
