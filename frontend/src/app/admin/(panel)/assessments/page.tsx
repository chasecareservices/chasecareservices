import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, PageHeader, formatDateTime } from "@/components/admin/ui";
import { AssessmentStatusBadge } from "@/components/assessments/AssessmentStatusBadge";
import { requireStaff } from "@/lib/admin/session";

export const metadata = { title: "Assessments" };

const VIEWS = [
  { key: "review", label: "To review", statuses: ["submitted"] },
  { key: "open", label: "Booked", statuses: ["booked", "in_progress"] },
  { key: "done", label: "Approved", statuses: ["approved"] },
  { key: "all", label: "All", statuses: [] as string[] },
] as const;

export default async function AssessmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const { show } = await searchParams;
  const staff = await requireStaff();
  if (!staff.can("clients.view") && !staff.can("care_ops.view"))
    redirect("/admin?denied=1");
  const { data: rows } = await staff.supabase
    .from("care_assessments")
    .select(
      "id, person_name, template_name, status, visit_at, submitted_at, assessor_name, link_token, assessor:profiles!care_assessments_assessor_id_fkey(full_name)",
    )
    .order("visit_at", { ascending: false, nullsFirst: true })
    .limit(300);
  const all = rows ?? [];
  // Care plans due for review in the next two weeks (or overdue): time to reassess.
  const soon = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const { data: due } = staff.can("clients.view")
    ? await staff.supabase
        .from("care_plans")
        .select(
          "review_date, client:care_clients!inner(id, full_name, is_active)",
        )
        .lte("review_date", soon)
        .eq("client.is_active", true)
        .order("review_date")
    : { data: null };
  const count = (statuses: readonly string[]) =>
    statuses.length
      ? all.filter((r) => statuses.includes(r.status)).length
      : all.length;
  const view =
    VIEWS.find((v) => v.key === show) ??
    (count(["submitted"]) ? VIEWS[0] : VIEWS[1]);
  const list = view.statuses.length
    ? all.filter((r) => (view.statuses as readonly string[]).includes(r.status))
    : all;

  return (
    <>
      <PageHeader
        title="Assessments"
        intro="Home visits by a nurse before care starts. The nurse fills in the form on her phone; you review and approve it here."
        actions={
          <>
            <Link
              href="/admin/assessments/templates"
              className="inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-brand-800 ring-2 ring-brand-800 hover:bg-brand-50"
            >
              Assessment forms
            </Link>
            <Link
              href="/admin/assessments/care-plans"
              className="inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-brand-800 ring-2 ring-brand-800 hover:bg-brand-50"
            >
              Care plan templates
            </Link>
            {staff.can("clients.edit") && (
              <Link
                href="/admin/assessments/new"
                className="inline-flex min-h-11 items-center rounded-full bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Book a visit
              </Link>
            )}
          </>
        }
      />
      {due?.length ? (
        <Card title="Reassessment due" className="mb-6">
          <ul className="divide-y divide-gray-100 text-sm">
            {due.map((d) => {
              const c = d.client as unknown as {
                id: string;
                full_name: string;
              };
              return (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span>
                    <Link
                      href={`/admin/care-clients/${c.id}`}
                      className="font-semibold text-brand-800 underline"
                    >
                      {c.full_name}
                    </Link>{" "}
                    <span
                      className={
                        d.review_date! < today
                          ? "font-semibold text-red-800"
                          : "text-muted"
                      }
                    >
                      · care plan review{" "}
                      {d.review_date! < today ? "overdue since" : "due"}{" "}
                      {d.review_date}
                    </span>
                  </span>
                  {staff.can("clients.edit") && (
                    <Link
                      href={`/admin/assessments/new?client=${c.id}`}
                      className="font-semibold text-brand-700 underline"
                    >
                      Book a reassessment
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}
      <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={`/admin/assessments?show=${v.key}`}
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
              const nurse =
                (r.assessor as unknown as { full_name: string } | null)
                  ?.full_name ??
                (r.assessor_name
                  ? `${r.assessor_name} (by link)`
                  : r.link_token
                    ? "by link"
                    : undefined);
              return (
                <li key={r.id}>
                  <Link
                    href={`/admin/assessments/${r.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-gray-50"
                  >
                    <span>
                      <span className="block font-semibold text-brand-900">
                        {r.person_name}
                      </span>
                      <span className="block text-sm text-muted">
                        {r.template_name}
                        {nurse ? ` · ${nurse}` : ""}
                        {r.visit_at
                          ? ` · visit ${formatDateTime(r.visit_at)}`
                          : ""}
                        {r.submitted_at
                          ? ` · sent ${formatDateTime(r.submitted_at)}`
                          : ""}
                      </span>
                    </span>
                    <AssessmentStatusBadge status={r.status} />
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
