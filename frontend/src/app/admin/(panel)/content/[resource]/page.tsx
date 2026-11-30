import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice, PageHeader, adminButton, formatDateTime } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { getResource } from "@/lib/admin/resources";
import { PendingButton } from "@/components/feedback/PendingButton";
import { moveResource } from "../actions";

type Props = { params: Promise<{ resource: string }>; searchParams: Promise<{ deleted?: string; moved?: string; moveError?: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: getResource((await params).resource)?.title ?? "Content" };
}

const STATUS_STYLE: Record<string, string> = {
  published: "bg-green-100 text-green-800",
  draft: "bg-gray-200 text-gray-700",
  archived: "bg-gray-100 text-gray-500",
};

export default async function ResourceListPage({ params, searchParams }: Props) {
  const resource = getResource((await params).resource);
  if (!resource) notFound();
  const { deleted, moved, moveError } = await searchParams;
  const staff = await requirePermission(`${resource.section}.view`);

  const canMove = resource.fields.some((f) => f.name === "sort_order") && staff.can(`${resource.section}.edit`);
  const groupCols = resource.order.map((o) => o.column).filter((c) => c !== "sort_order");
  const columns = ["id", "slug", "status", "service_group", "sort_order", ...groupCols, ...resource.columns.map((c) => c.name)];
  const available = new Set(resource.fields.map((f) => f.name).concat(["id", ...groupCols]));
  let query = staff.supabase.from(resource.table as "services").select([...new Set(columns.filter((c) => available.has(c)))].join(", "));
  for (const o of resource.order) query = query.order(o.column, { ascending: o.ascending, nullsFirst: false });
  if (resource.exclude) query = query.neq(resource.exclude.column, resource.exclude.value);
  const { data, error } = await query.limit(500);
  const rows = (data ?? []) as unknown as Record<string, unknown>[];

  const show = (row: Record<string, unknown>, name: string) => {
    const col = resource.columns.find((c) => c.name === name);
    const v = row[name];
    if (name === "status") return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[String(v)] ?? ""}`}>{col?.options?.find((o) => o.value === v)?.label.replace(/ \(hidden\)/, "") ?? String(v)}</span>;
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (/_at$/.test(name)) return formatDateTime(v as string | null);
    if (v === null || v === undefined || v === "") return <span className="text-muted">—</span>;
    return col?.options?.find((o) => o.value === v)?.label ?? String(v);
  };

  return (
    <>
      {deleted && <Notice>Deleted.</Notice>}
      {moveError && <Notice tone="error">Couldn&apos;t change the order. Please try again.</Notice>}
      <PageHeader
        title={resource.title}
        intro={resource.intro}
        actions={
          staff.can(`${resource.section}.create`) && (
            <Link href={`/admin/content/${resource.key}/new`} className={adminButton}>
              Add {resource.singular}
            </Link>
          )
        }
      />
      {error && <Notice tone="error">Could not load this list: {error.message}</Notice>}
      {canMove && (
        <p className="mb-3 text-sm text-muted">
          Use the <strong>↑ ↓</strong> arrows to change the order things appear in on the website{groupCols.length ? " (within each group)" : ""}.
        </p>
      )}
      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-gray-200">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase tracking-wide text-muted">
            <tr>
              {resource.columns.map((c) => (
                <th key={c.name} scope="col" className="px-4 py-3">
                  {c.label}
                </th>
              ))}
              {canMove && (
                <th scope="col" className="px-4 py-3">
                  Order
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((row, ri) => {
              const group = groupCols.map((c) => String(row[c] ?? "")).join("|");
              const firstInGroup = ri === 0 || groupCols.map((c) => String(rows[ri - 1][c] ?? "")).join("|") !== group;
              const lastInGroup = ri === rows.length - 1 || groupCols.map((c) => String(rows[ri + 1][c] ?? "")).join("|") !== group;
              return (
              <tr key={String(row.id)} id={`row-${row.id}`} className={`scroll-mt-24 hover:bg-gray-50 ${moved === row.id ? "bg-brand-50" : ""}`}>
                {resource.columns.map((c, i) => (
                  <td key={c.name} className="px-4 py-3">
                    {i === 0 ? (
                      <Link href={`/admin/content/${resource.key}/${row.id}`} className="font-semibold text-brand-800 underline-offset-2 hover:underline">
                        {String(row[c.name] ?? "(untitled)").slice(0, 90)}
                      </Link>
                    ) : (
                      show(row, c.name)
                    )}
                  </td>
                ))}
                {canMove && (
                  <td className="px-4 py-2">
                    <div className="flex gap-1">
                      {(["up", "down"] as const).map((dir) => {
                        const disabled = dir === "up" ? firstInGroup : lastInGroup;
                        return (
                          <form key={dir} action={moveResource}>
                            <input type="hidden" name="__resource" value={resource.key} />
                            <input type="hidden" name="__id" value={String(row.id)} />
                            <input type="hidden" name="direction" value={dir} />
                            <PendingButton
                              pendingLabel="…"
                              disabled={disabled}
                              aria-label={`Move ${String(row[resource.columns[0].name] ?? "item")} ${dir}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold text-brand-800 ring-1 ring-gray-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              {dir === "up" ? "↑" : "↓"}
                            </PendingButton>
                          </form>
                        );
                      })}
                    </div>
                  </td>
                )}
              </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={resource.columns.length + (canMove ? 1 : 0)} className="px-4 py-10 text-center text-muted">
                  Nothing here yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
